## v0.36.18
- Desktop watchlist percent reserved whole EN/AR; bell/remove never overlay; formatted alert prefill.

## v0.36.17 — Spot first-open calm loading, dynamic footer label

- Founder-approved fix after live owner audit 2026-12-24 (Sifting
  key rotation; spot itself LIVE and correct). Root causes: the
  Pulse price cell printed the personal-feed error text whenever
  spot had no bar yet — including while still loading — and the
  first history fetch had no retry, so one transient proxy/
  upstream failure (cold start, key propagation) showed the error
  panel until an auth-state re-render re-ran the feed effect.
  Now history retries transient failures with backoff (3 attempts)
  behind a calm loading state; the error panel appears only after
  retries are exhausted, EN/AR, and gate denial (guest/non-owner)
  is never retried and never reaches the network. Feed effect
  identity is stable across Supabase auth events (no candle clear
  + refetch on token refresh/focus).
- Footer copy follows the displayed symbol EN/AR: XAUUSD spot
  reads personal-use-only, GOLD perp wording only on GOLD, generic
  charting-only elsewhere; footer tooltip likewise. Header/Pulse/
  status/search labels audited — already symbol-dynamic.
- Owner gate, personal-use-only scope and GOLD perp unchanged.

## v0.36.16 — Watchlist-row alert polish, Trust refresh, measured performance

- Founder-approved round-3 suggestions 6+5+3 (2026-12-24). The
  watchlist-row bell + quick sheet existed since v0.32; this batch
  closes its gaps: identical active alert (same symbol, direction
  and price) is named in the sheet EN/AR and create is disabled
  instead of duplicating, a functional guard keeps a double-tap
  at exactly one alert, rows without a live price (DXY "—") have
  the bell disabled with the honest no-live-price reason in
  aria-label/title (no fake-price alert), Escape cancels cleanly
  like Cancel/backdrop with no state change, and the bell target
  is 44x44 phone and desktop dock (was 36x40 / 32x28). Prefill
  stays the row's live price +0.5% above (below = -0.5%), target
  editable and validated on the chosen side, chart symbol never
  switches, tab-open labelling kept EN/AR. Pure logic extracted
  to apps/web/src/alerts/quickAlert.ts.
- Watchlist columns checked in code at phone width: price/% stack
  nowrap whole, volume and sparkline yield (hidden) so symbol and
  price never clip — kept as designed; the bell column widening
  comes from the flexible symbol column (84px floor kept). No
  other column defect found; 3 zones, Heatmap/Tint footer
  reserve, Arabic GOLD subtitle and Pulse untouched.
- Trust comparison refreshed to facts checked 2026-12-24:
  TradingView Basic 30 drawings/chart, 2 indicators/chart,
  1 chart/1 layout, 3 server price alerts expiring after
  1 month, ads; Charts 500 drawings/symbol, 20 indicator kinds
  up to 12 instances, 19 drawing tools, up to 6 panes, up to
  10 watchlists x 50 symbols (Vela free 10/list vendor-claimed,
  checked 2026-12-24), Arabic RTL interface audited with legal
  body + CLATS analysis English, tab-open alerts only.
  TradingView wins server alerts, data breadth and
  Pine/community — named in the table. GOLD is the Binance
  XAUUSDT perpetual, not spot; DXY not connected; Charts is not
  a complete TradingView replacement; no "unlimited" claim.
- Measured performance section added to Trust EN/AR from
  `npm run perf` on the production build, 2026-12-24:
  JS 286,585 gzip bytes, CSS 24,072 gzip bytes, 310,657 gzip
  bytes total (rounded in copy: 287/24/311 KB); engine
  EMA20+RSI14+MACD+VWAP on synthetic candles in Node about
  0.3 ms/run at 500 candles and about 1.4 ms/run at 5,000
  (timings vary with machine load; bundle bytes are exact).
  Method stated in copy; no browser FPS/memory claim and no
  competitor performance numbers.
- Rendered pixels unverified until live audit after
  Founder-approved push/deploy; fresh first-visit and desktop
  remain unverified by this batch.

## v0.36.15 — Arabic Pulse nearest-level full row

- Live guest audit 2026-12-24 (v0.36.14, phone portrait):
  English Pulse PASS (nearest-level whole in its own full-width
  row), Arabic percent + mood whole in RTL, but the Arabic
  nearest-level chip squeezed into a narrow pill at the far-left
  edge, text wrapping into overlapping lines clipped off screen,
  distance unreadable.
- Root cause: specificity. The legacy RTL collapsed-strip
  nowrap rule (attribute + two classes) outranked the v0.36.14
  phone wrap rule (two classes; media queries add no
  specificity), so the Arabic collapsed strip never wrapped and
  the full-row chip shrank into leftover row space. Phone-only
  RTL rules at winning specificity now wrap the strip and
  reserve the nearest-level chip its own full-width row with a
  wrapping label and whole distance, identical to English;
  desktop untouched. Pulse stays in the measured top stack, so
  the extra row pushes pills down instead of overlapping.
- Class audit (RTL phone): session/chips/FX hidden in collapsed
  and wrap whole in expanded; live/tag/avg hidden at phone
  width; percent/mood already whole; toggle mirrors via
  margin-inline-start. Only nearest-level had this pattern.
- Rendered Arabic proof pending live audit after deploy; fresh
  first-visit quick-start and desktop remain unverified by this
  batch.

## v0.36.14 — Phone whole labels: Pulse, watchlist bottom, GOLD note

- Live guest audit 2026-12-24 (v0.36.13, phone portrait, EN+AR)
  found three truncations; desktop was not the defect surface and
  is unchanged (all new rules are phone-width only).
- (a) Pulse percent, Risk-on/إقبال على المخاطرة mood and the
  Nearest-level chip ellipsized: the collapsed strip was
  nowrap+hidden and each label could shrink with ellipsis.
  Percent and mood now size to their whole text, the strip wraps,
  and the nearest-level chip reserves its own full-width row with
  a wrapping label — whole meaning in English and Arabic, no
  ellipsis hiding it.
- (b) Watchlist Heatmap/Tint controls could rest partially
  clipped at the Add-symbol footer edge when scrolled. The
  footer stays static in-flow; the scroll region now reserves
  real end space (in-flow spacer + scroll-padding) so the last
  controls can always scroll fully clear above it.
- (c) The Arabic GOLD watchlist subtitle truncated
  ("…يتّبع ا"): the proxy note was confined to one grid column
  with nowrap+ellipsis. It now spans the row width and wraps
  whole in EN and AR.
- DXY "—" feed-not-connected remains known and honest, not a
  defect. Rendered proof pending live audit after deploy; fresh
  first-visit quick-start and desktop remain unverified by this
  batch.

## v0.36.13 — Watchlist zones: no sticky header/footer overlap

- Desktop defect (morning live check 2026-12-24, returning
  profile): at the watchlist's initial scroll position only GOLD
  perp and DXY showed, with the sticky Add symbol footer sitting
  under the CRYPTO heading hiding BTC/ETH — reading as the end
  of the list; after scrolling, the sticky Watchlist header
  overlapped the Pulse line. Root cause: one scroller with a
  sticky header (transparent on desktop) and a sticky footer
  covering the rows beneath it.
- The watchlist is now three in-flow zones that cannot overlap:
  fixed head (title + Pulse), one scroll region (list tabs, rows
  first, list/screener/calendar/sort/heatmap tools below), and a
  static Add/Import footer. No sticky element remains in the
  watchlist, so nothing covers rows or Pulse at any scroll
  position; default rows render before management chrome on
  phone and desktop, English and Arabic. Rendered proof pending
  live audit after deploy.

## v0.36.12 — CLATS labels anchored to origin; quick-start reserved

- CLATS labels (levels, zones, BOS/CHoCH trendlines, channels) are
  data-anchored at the mark's origin candle/zone and travel with
  pan/zoom on both axes, y on the line. The v0.36.7 left-edge
  clamp that pinned labels while the chart moved underneath is
  removed: when the origin is off-screen the label hides with it,
  never pins. User drawing labels unchanged.
- Includes the unpushed v0.36.11 quick-start/watchlist work below.

### Quick-start rows reserved; watchlist Add always visible

- Phone portrait: the v0.36.10 in-flow quick-start sat outside the
  measured top stack, so the absolute 15m/Indicators pill row landed
  on it and truncated its labels. Quick-start now lives inside the
  measured top stack (pills start below it) and reserves two full
  rows on phone — Draw / CLATS marks, then Sign in to sync + dismiss
  — so every label renders whole in English and Arabic. Desktop
  keeps one compact row; dismiss persistence and actions unchanged.
- Watchlist drawer on phone is an explicit full-height scroller and
  Add symbol / Import now sit in a sticky footer above the bottom
  edge and safe area, always fully visible with the default rows
  instead of clipped at the fold; rows scroll beneath it.

## v0.36.10 — Quick-start no longer overlays chart/watchlist

- Guest quick-start (Draw / CLATS marks / Sign in to sync) was a
  fixed bottom bar over the lower chart, obscuring watchlist rows
  (ETH) and Add symbol. It is now one compact in-flow strip under
  Pulse that reserves its own space, and it hides whenever any
  panel, drawer, dock, search, profile or dialog is open — so it
  can never cover chart, watchlist or controls on phone/desktop.
  Dismiss persistence and chip actions unchanged.

## v0.36.9 — Footer OHLC readout keyed by symbol+interval

- Footer status-strip / data-window OHLC retained the prior
  symbol's candle after a symbol switch (BTC values while on
  GOLD): the pinned candle was unkeyed and pin persistence kept
  it when the remounted canvas reported null. The readout is now
  keyed by symbol+interval (custom interval label included), so
  a switch reads blank in the same render and the stored candle
  is dropped — never prior-symbol values, no resurrection on
  switching back. Tap/hover pinning within one symbol unchanged.

## v0.36.8 — STALE scope fix + GOLD watchlist seed

- Persistent "STALE — reconnecting" + paused alerts while prices
  updated: the watchlist ticker connection reported one global
  flag, and a disposed socket's async onclose could fire after its
  replacement opened, latching it false forever. Ticker liveness
  is now per Binance market (spot/futures), scoped to the open
  symbol; owner XAUUSD spot is governed only by its own quote poll
  (2 consecutive poll failures -> reconnecting, success -> live).
  Open-symbol alerts evaluate on their own live chart feed.
- GOLD perp watchlist "--" after refresh: mini-tickers only push
  on change, so illiquid pairs never populated. Missing
  watchlist/alert pairs are seeded from REST 24h snapshots
  (futures included), re-seeded every 60s while still missing;
  live WS ticks always win.

## v0.36.7 — XAUUSD market-break gaps + CLATS labels visible

- Spot gold closures are not missing data: gap detection for
  XAUUSD ignores expected closures (daily break 17:00-18:00
  America/New_York, weekend Fri 17:00 -> Sun 18:00 ET, DST-aware,
  2h provider-variance tolerance); genuinely missing trading
  opens still warn. CLATS usable segment now spans breaks/weekends
  instead of restarting after each one (1h segment was <50 bars).
  Ask-CLATS reads owner XAUUSD candles (no Binance pair needed).
- CLATS labels visible: level/zone label x is brought inside the
  visible plot (same y, on its line) — anchors hundreds of bars
  old left visible lines unlabeled in the default viewport,
  phone and desktop. User drawing labels keep exact anchoring.
- Proxy history window widened to 2x calendar time so 1000
  trading bars actually return (was ~752); function redeploy
  needed for that part. Guests/non-owners unchanged.

## v0.36.6 — XAUUSD spot history depth 1000 bars

- Owner personal XAUUSD history 96 -> 1000 display bars (parity with
  Binance initial history): CLATS gets full structure depth, Replay
  "Start 100 bars back" lands at bar 900/1000 instead of bar 1.
  Aggregate intervals request 1000*factor base bars (3m 3000, 2h
  2000, 6h 6000, 12h 12000) capped at proxy MAX_LIMIT 12000; proxy
  upstream fetch no longer truncates H4 at 2000 1h bars. Guards:
  30s client history cache (guest/non-owner denied before cache),
  display slice capped 1000, live-append capped 1000, proxy cache
  bounded 32 entries. Function must be redeployed for >1000 base
  bars; direct intervals work with deployed cap 1000 already.
  Spot bars now carry closed flags (bucket-end) — CLATS previously
  filtered out every Sifting bar as not-known-closed, so marks were
  empty at any depth. Guests/non-owners unchanged; GOLD unchanged.

## v0.36.5 — XAUUSD CLATS + Replay owner feed

- Owner personal XAUUSD feed now counts as connected (pair null only
  means no Binance pair): CLATS analysis, Bar Replay, alert price +
  panel current price use loaded owner candles. Guests/non-owners
  unchanged setup-required; GOLD perp unchanged. Drawings already
  rendered on owner canvas (audited, no gate change needed).

## v0.36.4 — XAUUSD proxy contract alignment

- Client + function source aligned to the deployed sifting-xauusd
  contract exactly: `GET /candles?tf=M15&limit=96` ->
  `{symbol,tf,candles:[{t,o,h,l,c,v}]}` (tf M1/M5/M15/M30/H1/H4/
  D1/W1/MN1, ascending, t ms; 3m/2h/6h/12h aggregate client-side),
  `GET /quote` -> `{symbol,bid,ask,mid,ts}`, unknown paths 404
  `unknown path /<path>`. H4 aggregates upstream 1h server-side.
- verify_jwt stays ON (platform JWT verification + in-function
  identity/allowlist); secrets unchanged: `SIFTING_API_KEY`,
  `SIFTING_PERSONAL_USE_CONFIRMED`, `XAUUSD_OWNER_ALLOWLIST`.
  GOLD perp unchanged, guests/non-owners unchanged.

## v0.36.3 — XAUUSD no-usable-bars repair

- Proxy: removed manual `Accept-Encoding: gzip` upstream header
  (can stop runtime auto-decode, leaving unparsable body). Upstream
  has no 4h bar size: proxy maps 4h→1h, client aggregates 1h→4h
  UTC buckets (also 3m/2h/6h/12h from base). Owner-only diagnostic
  meta on proxy responses: upstream status, bar count, first/last
  bar time, requested/upstream interval — never key or upstream
  error body; unparsable upstream body is `upstream_bad_body` 502.
- Client: empty bars throw `no_bars` with diag; owner error panel
  shows safe code (e.g. `no_bars · upstream 200 · bars 0`).
  GOLD perp unchanged, guests/non-owners unchanged.
- NOTE: redeploy sifting-xauusd Edge Function for proxy change.

## v0.36.2 — XAUUSD personal feed repair

- Root cause: XAUUSD pair is null, so main chart always rendered
  setup panel even when owner fetch returned 200. Canvas now renders
  for allowlisted owner; owner feed failure shows distinct EN/AR
  error (not setup), empty bars are error not live.
- Proxy bars: order=desc + interval-sized recent start window so
  limit=1000 returns newest bars (was oldest of 90d asc).
- Client: parse Sifting quote b/a (bid/ask), normalize s/ms time,
  dedupe + sort desc bars ascending. GOLD perp unchanged.
- NOTE: redeploy sifting-xauusd Edge Function for proxy change.

## v0.36.2 — PWA stale-bundle fix

- Env-only redeploy of v0.36.0 left installed PWA on cached JS
  without the personal-gate env, so owner sign-in still showed
  setup-required. Service worker now auto-activates on install
  (skipWaiting + clients.claim, old shell caches deleted),
  registers with updateViaCache "none", checks for updates on
  load/foreground, reloads once on controllerchange (never on
  first install), and navigations fetch no-store. Market/API
  stays network-only, never cached. GOLD perp unchanged.

## v0.36.0 — XAUUSD spot personal-use only

- Personal flag + signed-in owner allowlist gate (env-configured, no
  hardcoded identity); guests/non-owners/flag-off stay setup-required.
  Proxy verifies Supabase JWT + allowlist secret before cached or
  upstream data; rights gate renamed personal-use confirmed; cache +
  per-owner rate limit; Sifting key server-side only. EN/AR
  "Personal use only — not public display" labels. GOLD perp unchanged.

## v0.35.1 — XAUUSD spot setup-state repair

- Search/watchlist XAUUSD spot note now setup-required EN/AR (was not-verified/Binance); spot empty screen uses spot rights copy (was DXY copy); not-connected heading clear of tool rail portrait; Pulse/status show honest setup state instead of dash. GOLD perp unchanged, spot flag still off.

## v0.35.0 — XAUUSD spot (Sifting) flag-off

- XAUUSD spot integration built behind flag OFF: server proxy holds key, rights gate, GOLD perp unchanged, setup-required labels EN/AR, Trust conditional copy. Not live until Pro/written permission + Founder enable steps.

# Changelog

## v0.34.0 — calendar/news lite, journal depth, formula library (2026-12-22)
- Screener RSI column portrait fix: fixed table layout with column
  shares, numeric cells nowrap/end-aligned, symbol/label ellipsis
  (label hidden <=640px), drawer capped inside viewport edges.
- Economic calendar + news lite (honest lite): rights check found no
  free source granting public display/redistribution at $0 (FRED is
  key-gated with third-party-permission + caching limits; commercial
  calendar/news APIs gate display rights behind paid plans; scraping
  would breach terms/republish headlines). Panel shows indicative
  recurring-pattern dates computed on-device (weekly US jobless
  claims Thu 08:30 ET, Employment Situation usually first Friday,
  CPI/PPI mid-month windows) labelled indicative/not live/not an
  official schedule EN/AR, plus link-outs to official BLS/BEA/
  Federal Reserve calendars and press pages. No fetch, no scraping,
  no republished headlines, no fake live. Trust page states this.
- Replay journal depth: win/loss/breakeven, win rate, R multiple
  stats (total/avg win/avg loss/best/worst/profit factor) and
  expectancy in R over stop-bearing entries only (unknown R
  excluded, never zero); CSV export gains tags + clats_episode
  columns; JSON export with stats; free-form tags + CLATS episode
  tag on entries (validated/sanitized on load).
- Saved custom-formula library: save named formulas (max 50,
  replace-by-name), list/apply (adds a formula indicator instance,
  instance/pane caps honoured)/delete; validated via the existing
  safe parser, no eval; invalid stored/synced formulas dropped.
  Persisted local (chartedlife.savedFormulas) and synced additively
  under settings.savedFormulas; included in data export.
- Data sources/feed unchanged: GOLD stays Binance XAUUSDT perpetual,
  no feed/binance.ts change. Server alerts remain flag-off, not live.

## v0.33.0 — R2-B desktop-depth batch (2026-12-22)
- 6-pane desktop grid (3×2 wide / 2×3 tall) + colour-linked symbol sync across panes; crosshair sync kept; phone single-chart non-regression.
- Screener-lite: Binance catalog snapshot top-200 by 24h volume, RSI(14) daily for top-40, %/volume filters + sort, tap opens symbol; honest client-snapshot/delayed limits.
- Pitchfork + fib channel drawing tools (19 total, cap 500/symbol unchanged), 3-point placement, picking/handles EN/AR.
- Import: TradingView layout/drawings JSON detected and plainly refused (undocumented format, misplacement/terms risk); own JSON + TV watchlist TXT unchanged. Research doc local only, excluded from push.
- Server alerts remain flag-off, not live.

## v0.32.2 — watchlist row + RTL panel repairs (2026-12-22)
- Watchlist row portrait: symbol priority with an 84px floor,
  sparkline yields in the drawer, Move becomes an icon-only
  overflow select (38px, native picker, aria-label kept) so
  GOLD/BTC labels stay readable; price/change stacked nowrap.
  Desktop dock keeps readable Move text with a 72px symbol floor.
- RTL indicators panel no longer clips the left edge in portrait:
  control-bar panels are fixed inside both viewport edges
  (EN + Arabic) below the pill row; desktop anchoring unchanged.

## v0.32.1 — R2-A audit repairs (2026-12-22)
- Multi-select: long-press (touch + mouse) reliably enters sticky
  multi-select (live selection mirror, pressed drawing always
  included); plain taps then toggle, count bar shows from 1,
  group delete/move kept.
- Watchlist row rebuilt as one grid row (symbol | price/change
  nowrap | spark | bell | move | remove) phone + desktop EN/AR;
  no vertical price wrap or giant icon columns.
- Alert-from-row opens a quick sheet prefilled +0.5% above with
  -0.5% below option, editable price/direction validation, and
  in-sheet confirmation. No instant cross at current price.
- Formula expression is a full-width textarea.
- Watchlists single source of truth: active list derived, adding
  to a custom list never touches the main list, counts consistent.
- Arabic indicator catalog names.

## v0.32.0 — R2-A improvement batch (2026-12-22)
- Drawings 16 -> 17 tools: arc (3-point quadratic curve; parallel
  channel + ellipse already existed and were verified, not re-claimed).
  Magnet mode snaps drawing points to nearest candle OHLC (~14px).
  Multi-select: Shift-click toggle, touch long-press toggle,
  Shift-drag box-select; group move + group delete (locked kept).
  Cap unchanged: 500 drawings/symbol, never the paywall.
- Indicators 16 -> 20 kinds (still max 12 instances / 3 panes):
  VWAP Bands (UTC-day, volume-weighted deviation), RSI Divergence
  (confirmed-pivot markers, no future leak), SMC-lite (BOS/CHoCH +
  order-block lite, deterministic heuristic, not advice), Formula
  lite (EMA/SMA/RSI arithmetic over OHLCV, safe recursive parser,
  no eval/code execution, invalid formula labelled).
- Watchlist multi-list: up to 10 named lists, 50 symbols/list,
  create/rename/delete (last list kept), move symbol between lists,
  alert-from-row quick cross alert (tab-open honesty kept). Legacy
  watchlist migrates; lists sync additively in settings.watchlists.
- Performance proof: scripts/perf-benchmark.mjs + PERFORMANCE.json
  (engine compute at 500/2,000/5,000 candles + bundle gzip; no
  browser FPS claim). Server alerts remain flag-off (v0.31.0,
  Founder deploy later) — tab-open alerts are still the live truth.
- EN/AR copy + Trust counts updated (17 tools, 20 kinds).

## v0.31.0 — server alerts beta setup (2026-12-22)
- Full batch built locally, feature-flagged OFF until a VAPID public
  key is configured: client push opt-in EN/AR (signed-in only,
  honest beta/not-guaranteed/iPhone Home Screen copy), service
  worker push + notificationclick, alert sync to Supabase
  server_alerts (RLS own rows), Edge Function evaluator
  (supabase/functions/evaluate-alerts, VAPID from env secrets only),
  migration + cron setup docs. Caps 10 active/user, 20 push/day,
  30-day expiry. Tab-open alerts unchanged as fallback; UI labels
  server push "coming in beta setup" until deployed + real-device
  tested. No deploy/secrets in this batch.

## v0.30.11 — symbol/timeframe persistence (2026-12-22)
- Founder repro: change BTC→GOLD, refresh, chart back to BTC.
  Root cause: main symbol/interval state was never persisted
  (only pane-2 symbol was); init always defaulted BTCUSDT/15m.
- Last symbol + timeframe now save to localStorage on every
  change and restore on load (validated; GOLD=XAUUSDT perp
  restores). Share link still wins for that landing.

## v0.30.10 — phone header logo repair (2026-12-22)
- Root cause: the <=480px span-hide rule outranked the brand-lockup
  rule (the :not argument counts toward specificity), hiding the
  whole lockup incl. the 18px HD mark on phone portrait EN+AR.
  Span-qualified lockup selector now wins by specificity + order;
  brand text still yields <=900px, mark visible phone + desktop,
  never mirrored in RTL. Service worker cache bumped to v0.30.10.

## v0.30.9 — HD rendered logo final (2026-12-22)
- Tier 1 is now the photorealistic HD rendered master (polished gold
  C, glossy red heartbeat, red/green candles, faceted gold diamond on
  navy): app icons 512/384/192, apple-touch 180, maskable 512
  (master intrinsic padding verified inside the safe circle),
  header mark and og/twitter image.
- Tier 2 silhouette favicon (`favicon.svg` + 16/32 PNG) unchanged —
  flat gold C + bold red pulse, readable at actual 16px.
- Manifest icons are the PNG tier-1 ladder + maskable; service
  worker cache bumped to v0.30.9.

## v0.30.8 — two-tier logo system (2026-12-22)
- Tier 1 luxury master (`logo.svg`, header/og/app icons 64-512 +
  maskable/apple): metallic gold gradient C with bevel rim + sheen,
  glossy red ECG with gold node, red/green gradient candles, faceted
  gold diamond, radial navy. Parametric SVG; PNG ladder rendered from
  the same geometry/colour stops.
- Tier 2 silhouette favicon (`favicon.svg` + 16/32 PNG): flat gold C
  (thicker stroke), bold simplified red pulse, two candle blocks, no
  gradient/gloss — readable at actual 16px.
- Manifest theme/background and theme-color now equal the tile navy
  `#0d1d33` exactly; service worker cache bumped to v0.30.8 and
  precaches `logo.svg` + favicon PNGs. Header mark unmirrored in RTL.

## v0.30.7 — approved v7 logo (2026-12-22)
- New ChartedLife Charts mark everywhere: favicon.svg (gold C ring,
  red pulse/candles, green candles, gold diamond on navy), header
  logo beside CHARTEDLIFE on phone and desktop (never mirrored in
  Arabic RTL; brand-text hide breakpoints unchanged), PWA/maskable/
  apple-touch icons replaced.
- og:image + twitter:image point at the 512px icon on Cloudflare
  Pages; twitter card is summary_large_image.
- Service worker cache bumped to v0.30.7 so the new favicon/icons
  refresh instead of serving the old shell cache.

## v0.30.6 — PWA/trust audit repairs (2026-12-22)
- Service worker precache points at the real root icon paths
  (`./icon-192.png` etc.), cache version bumped; guard test asserts
  every precache path exists in `public/`.
- Trust comparison table fits phone portrait as stacked labelled
  cards (EN/AR RTL); desktop table unchanged.
- Install is a visible tappable button in footer and profile:
  native prompt when captured, otherwise honest Android/iOS
  guidance dialog. Installed state still shown in profile.

## v0.30.5 — PWA install + offline (2026-12-22)
- Installable PWA: web app manifest (standalone, theme, EN/AR
  description, 192/512/maskable icons from the existing logo),
  install prompt captured with profile/footer entry, honest iOS
  Share → Add to Home Screen instructions, installed state shown.
- Service worker app-shell cache (versioned): shell cache-first,
  market/API/feed network-only (never cached, never fake-live),
  offline fallback to cached shell with an explicit offline/stale
  banner; updates prompt the user, never silent stale swap.
- Baseline 0% pill clear of the drawing rail; STALE grace origin
  fixed when ticker is dead but candle stream is live.

## v0.30.4 — comparison + trust (2026-12-22)
- In-app Trust & data sources page (footer/profile/status entry,
  `#trust`, EN/AR interface; legal/CLATS text stays English,
  disclosed): Binance spot/perp sources, GOLD perpetual not spot,
  DXY not connected, tab-open alerts (no server push yet), drawings
  up to 500/symbol never the paywall, export/delete, beta terms
  (free during beta, no card, not free-forever).
- Honest comparison vs TradingView Basic (free), figures checked
  Dec 2026 (plans change): drawings stay (500 vs 30), 16 drawing
  tools vs ~87, up to 12 indicator instances from 16 kinds vs 2,
  free Volume Profile + Anchored VWAP, no ads on Charts,
  phone/Arabic RTL; TradingView ahead on data breadth (spot
  XAUUSD/DXY/forex/indices/stocks), Pine/community, server alerts.
  Not a complete TradingView replacement.
- STALE anti-flicker: stale label only after a sustained disconnect
  (8s); brief drops keep the live label, alert pausing stays
  immediate.
- Label lanes: compare top tick below the EMA/overlay legend;
  Baseline % label right of the 0% pill (no overlap).

## v0.30.3 — persona repair batch (2026-12-21)
- Single-active phone panels (Profile/Layouts/Watchlist/Alerts swap,
  never stack); toast lane above selected-drawing toolbar.
- Arabic bidi date-time isolate (footer/status/data window/hover),
  legal date isolate, disclaimer wraps, range "All" localised,
  duplicate Kuwait timezone removed from status strip.
- Compare helper text matches %/ratio mode; segmented control
  never wraps. Single feed-status source: dead ticker can never
  show LIVE; frozen price marked stale.
- Legend colour keys (EMA/AVWAP/VP), native select/file/date dark
  styling, tools-panel section headings, secondary-text contrast
  floor, alert price input thousands separator on blur.

## v0.30.2 — focused repair (2026-12-21)
- VP legend == drawn POC/VAH/VAL lines (single visible-slice source).
- Compare secondary ticks inside plot right of rail, colour-matched pills.
- Phone data window pins tapped candle (hover/panel never override),
  Kuwait GMT+3 label; legend lanes stacked below pills.
- Watchlist dock: sparkline yields, symbol/volume never clip in 300px.
- Renko label lane below legend; Baseline zero interior + 0% pill,
  fill stops at zero, EMA legend hidden when not drawn.

## v0.30.1 — repair batch (2026-12-21)
- Ratio compare visible (slice root cause), %/ratio own-scale ticks,
  colour-matched legend, compare symbol search over full catalog.
- Custom interval: header/pill/status show aggregated label (90m),
  countdown to aggregated close, aggregated-aware gap detector,
  remove restores native, native timeframe choice ends aggregation.
- Phone data window: tapped candle persists into panel, readout
  date/time+volume+per-candle ATR, legend wraps (no truncation),
  EMA/SMA/RSI/ATR per-candle values formatted.
- Watchlist: 4-column dock grid (volume no longer wraps/overlaps),
  DXY honest blank + note, sort-scope labelled, heatmap toggle+legend.
- Renko brick % setting + on-chart label, source-candle volume label;
  Baseline zero line + above/below fill, distinct cyan, legend clear.
- Volume Profile numeric POC/VAH/VAL legend, histogram inside plot
  with label lane; AVWAP anchor marker + re-anchor at tapped candle.

## v0.30.0 — best-of-best batch (2026-12-21)
- Compare overlay: second symbol % normalized or ratio, own scale
  labelled (never faked onto price axis), legend + remove.
- Anchored VWAP (anchor at add, 100 bars back) + Visible Volume
  Profile POC/VAH/VAL; indicators 14 -> 16 kinds, fixture-tested.
- Renko (brick 0.5% last close, labelled) + Baseline chart types;
  custom interval aggregation (90m/3d etc, base x factor labelled).
- Data window (crosshair OHLC/%/volume + EMA/RSI values) in
  Objects/tools + visible-candles CSV export.
- Indicator + drawing-style templates (save/apply/delete),
  favourite-tools bar.
- Watchlist lite: price sort, 24h volume column, heatmap-lite.
- Replay paper journal lite (entry at replay price, note, R,
  CSV export; paper only) + deterministic alert-explanation card.
- Deferred: server alerts, data breadth/spot rights, Pine,
  footprint/DOM, broker execution. Ideas clean-room from rival
  study; no rival code copied.

## v0.29.2 — Esc + import stale state (2026-12-21)
- Escape closes the topmost dialog/panel even when a textarea or
  input is focused (capture phase, before tool-cancel); with no
  dialog open, Escape while typing leaves typing and tool alone.
- Import dialog reopens fresh: Cancel/Esc/X/apply clear text,
  preview and replace-arm; "nothing recognisable" shows only
  after Preview on truly unrecognisable input, never pre-preview.
- Closing import returns to the Watch panel/sheet when it was
  opened from there.

## v0.29.1 — crosshair + import entry (2026-12-21)
- Synced crosshair root-caused (default-off, toggle buried in
  Layouts): now defaults ON for grid (explicit off preserved in
  storage/layouts/cloud), toggle visible in the top bar and grid
  menu whenever grid > 1, gold dashed line at the same time in
  every other pane, clears on leave.
- Import entry in the Watch panel/dock and phone watchlist sheet;
  explicit Cancel button; watchlist apply label is context-aware
  ("Add N to watchlist"); preview flags symbols already in the
  watchlist and disables apply when nothing is new.
- Grid button opens a 1/2/4 menu (no blind cycle); back to 1
  keeps the active pane's symbol/timeframe; active pane gets a
  full border above the canvas; symbol change shows a loading
  state with no stale candles under the new header; Escape closes
  the topmost dialog/panel first.

## v0.29.0 — gap batch 2: 4-pane grid + import (2026-12-21)
- 4-pane grid desktop >=900px (1/2/4 layouts, 2x2): each pane own
  symbol/timeframe, active pane clear and owns search/timeframe
  controls, drawings per pane symbol, optional synced crosshair
  time, layout + current grid persist and sync (additive settings).
  Phone stays single-chart honestly; the grid is remembered.
  Identical symbol+interval panes share one REST request and one
  WebSocket (feed dedupe).
- Import path: own Charts export JSON round-trip
  (drawings/watchlist/layouts/alerts/indicators/chart type) and
  TradingView watchlist CSV/text symbols (BINANCE:BTCUSDT etc.)
  mapped against the Binance catalog, unmapped reported honestly
  (spot XAUUSD never maps to the perpetual). File picker + paste,
  preview before apply, drawings merge by default and replace only
  after a separate confirmation. Per-symbol drawings JSON export.
- Measure pill clamped fully inside the plot on both surfaces
  (right-edge clipping when B released over the price axis), pill
  tap reselects reliably incl. flipped-left pills.
- Performance proof (bundle, measured): JS 814.65 kB minified /
  241.44 kB gzip, CSS 111.84 kB / 20.25 kB gzip, HTML 2.57 kB /
  0.93 kB gzip (~263 kB gzip total, single JS chunk — code-split
  deferred, no runtime FPS claim).

## v0.28.1 — monthly/range polish (2026-12-21)
- Monthly/weekly/daily axis + crosshair labels read as months/dates
  (never a repeated clock time); candle countdown carries a day
  unit; data-gap detection is calendar-aware (monthly spacing is
  not missing candles, no false warning).
- Range presets backfill history where the feed allows, view long
  ranges on a readable interval, show active state, and state
  plainly when showing all loaded history since a date. Session
  bands fade at wide zoom and hide on daily+.
- Fib extension click-click-click places on the third click with
  hint feedback; measure readout is a full delta/%/bars pill that
  fits phone width.
- Compact selection toolbar clear of volume/time axis, footer
  grammar, distinct Ichimoku component colours + legend values,
  Objects rows single-line with hidden dimming, indicator search
  clear button.

## v0.28.0 — competitor-gap batch 1 (2026-12-21)
- Drawing breadth: ray, extended line, Fibonacci extension
  (3-point: swing + retracement point), measure tool (persistent,
  price/%/bars readout, counts toward the 500/symbol cap). All
  persist/sync/export with style toolbar, phone drag + desktop
  click/tap-tap. Parallel channel already existed.
- Indicator batch 2 (14 kinds total): Ichimoku Cloud (tenkan/kijun/
  senkou cloud fill/chikou), Supertrend, CCI, Williams %R, OBV —
  fixture-tested math, per-instance settings, searchable catalog.
- Monthly timeframe (1M, Binance-native), desktop range presets
  (1D/5D/1M/3M/1Y/All visible range, clamped to loaded history)
  and go-to-date. Heikin-Ashi already shipped earlier.
- Object tree lite: desktop dock Objects tab + phone tools sheet
  list drawings/indicators/alerts for the symbol with select,
  hide/show, lock (drawings), pause (alerts) and delete.
- Deferred honestly: server-side alerts and broader data breadth
  (spot gold/DXY rights) are not in this batch; alerts remain
  tab-open only.

## v0.27.1 — D3.1 alert-line polish (2026-12-21)
- Active alerts are visible on the chart (both surfaces): price
  alerts render a dashed gold line at the level with a bell badge
  and axis price tag; trendline alerts follow their line; RSI
  alerts render their threshold in the RSI pane (never a fake
  price line). Off-plot alerts show an honest edge pill with
  direction + price. Tapping/clicking a line, badge, tag or pill
  opens Alerts (dock on desktop, sheet on phone); deleting an
  alert removes its line immediately. Selected horizontal lines
  also get an axis price tag.
- Axis rhythm: price grid steps include 1.5x so spacing lands
  ~60px (was ~40px in the audit range); time labels are
  epoch-aligned with edge labels skipped, not clamped/displaced.
- Alerts dock fits the frame: internal scroll with bottom
  padding/scroll-padding, denser form — Pause/Delete row is
  never half-clipped at 959px height.
- Copy price closes the menu after a brief copied state and
  restores the crosshair; crosshair reappears after a drag;
  volume-pane hover keeps the time tag (price tag stays in the
  price pane); button zoom/reset/realtime ease over 180ms and
  panel/dock motion is a readable cubic-bezier (reduced-motion
  honoured throughout).
- Drawing toolbar is a single row on desktop, clear of the time
  axis, description in the button title. Watchlist last-price
  column widened (BTC unellipsised at 300px dock), Arabic Pulse
  labels never split, and thousands commas are consistent across
  axis/crosshair/live/header (Arabic Latin numerals).

## v0.27.0 — D3 desktop feel polish (2026-12-21)
- Crosshair axis tags on desktop (fine pointer): price tag on the
  price axis and time tag on the time axis, centred exactly on the
  crosshair (zero displacement, edge-clamped only), hidden on
  leave/touch; Arabic uses Latin numerals like the rest of the axis.
- Right-click chart context menu (desktop): add alert at the exact
  clicked price, horizontal line here, copy price, reset view / go
  realtime, snapshot/share. Anchored at the click, flips on
  overflow, never covers the price axis/live edge; keyboard
  accessible (arrows/Esc/Tab), outside click closes. Phone
  long-press unchanged.
- Motion/typography pass: 120–180ms ease-out panel/dock/palette
  transitions (prefers-reduced-motion honoured), 11/12/13/15px type
  scale with tabular numerals and dominant price, consistent hover
  fill, thin dark scrollbars across the desktop frame, zoom
  controls reveal on hover and keyboard focus.
- D2.1 minors fixed: dock tab budget (76/56/62/54px + collapse)
  fits the full "Watchlist" label in 300px, Arabic Close stays
  circular, Pulse line wraps instead of clipping EN/AR,
  Layouts/CLATS dock content fills the height, Arabic helper text
  bidi-plaintext (no ".Binance" orphan), palette name column wider
  with full name on hover.
- Axis density: desktop price grid uses nice steps at ~60px
  spacing (was 6 fixed divisions), volume pane ~8% (56–88px).
  Phone grid/volume/header unchanged (gated >=900px).

## v0.26.1 — D2.1 dock/palette/focus repair (2026-12-21)
- Dock is one real 300px container: chart margin, tab bar and panel
  width all derive from the same constant (no double reservation or
  empty void); tab switching replaces content (exactly one panel,
  one gold tab), Collapse/Close/Esc always work (Esc closes the sort
  menu first), no legacy dock mode. Watchlist columns budgeted to
  fit 300px with full symbols; Arabic dock mirrors with identical
  geometry.
- Focus mode Shift+F honours the Shift modifier explicitly and
  takes precedence over Fibonacci; help lists Shift+F; Esc exits
  focus (and deselects the tool when not in focus).
- Command palette is one centred 640px grid unit (input header,
  results below, same width), thin dark scrollbars, LAST/% populate
  from a REST 24h ticker snapshot plus live stream, and Popular no
  longer duplicates Recent.
- Split pane headers clear the rail, active pane has a gold header
  tint + border, and the top bar (symbol/interval/segmented control)
  reflects and targets the active pane.
- Rail icons group at the top with visible label+shortcut tooltips;
  Indicators dropdown aligns under its button with no label overlap.
- Phone header budget computed: icon-only controls (44px each) so
  sign-in/profile sits fully inside 360/390/540px viewports in
  English and Arabic; footer language button no longer clipped.

## v0.26.0 — D2 dock + panels (2026-12-21)
- Desktop (>=900px) tabbed right dock (300px): Watchlist / Alerts /
  Layouts / CLATS tabs, collapsible, non-modal, never blurs the
  chart; default open only >=1600px, choice persisted. Top-bar
  buttons open the dock to their tab. Watchlist dock rows are 32px
  with Symbol/Last/%/sparkline columns, one-line Pulse header and a
  styled sort menu (no native select on desktop).
- Indicators/Share/Timeframe are anchored dropdowns under the top
  bar; no desktop panel blurs the chart or covers the live edge by
  default.
- Command palette is one centred 640px unit (input + results
  aligned); NAME column shows real asset names, LAST/% populate
  from live tickers for visible/recent rows (honest — when absent),
  recent rows carry full columns.
- Rail groups with separators and label+shortcut tooltips; Share/
  Alerts duplication removed from the desktop rail (top bar owns
  them); tools flyout anchored to the rail.
- Split panes get header parity, active-pane gold border, click to
  activate; number-key timeframes target the active pane.
- Focus mode Shift+F hides top bar/rail/dock (status strip stays),
  Esc/Shift+F exits; plain f stays Fibonacci.
- Fixes: stray pill on non-active timeframe segment, duplicate
  feed label in status strip, hover OHLC adds candle time + %,
  phone header sign-in clipping (icon-only header buttons <=640px).
- Phone sheets/logic unchanged otherwise; EN/AR RTL, rail stays
  physical-left.

## v0.25.0 — D1 desktop frame (2026-12-21)
- Desktop (>=900px) becomes one continuous frame: 48px top bar
  (brand, symbol+price+% once, segmented timeframes, chart type,
  Indicators with count, Layouts, Split, Alerts, Share, shortcuts,
  sign-in; 32px ghost controls, gold active only) and a 24px status
  strip (live feed state with honest GOLD-perp wording, crosshair
  OHLC readout blank at idle, nearest level, symbol note, drawing
  count, timezone, quiet Privacy/Terms/language, version).
- Pulse dissolved on desktop: mood/strongest/weakest/session move
  to the watchlist header; footer and floating timeframe/Indicators
  pills removed on desktop; chart bleeds to frame edges (>=90%
  height idle at 1920x959); flat chart background (no radial glow);
  tabular numerals.
- Command-palette search on desktop: Ctrl/Cmd+K or / opens, column
  results (Symbol/Name/Venue/Last/24h %), arrow-key navigation with
  wrap, Enter opens, Esc closes; catalog/star behaviour unchanged.
- Phone (<900px) unchanged: all desktop elements gated, existing
  phone UI, Pulse, pills and chart ambience untouched. EN/AR RTL,
  rail stays physical-left. Dock tabs/rail flyouts/focus mode are
  D2; crosshair tags/context menu are D3.

## v0.24.2 — panel close-button + Arabic header fix (2026-12-21)
- Close button sits in its own header row in every panel (layouts,
  shortcuts, share, watchlist, alerts) — never over title or
  description, EN/AR, phone + desktop. Esc also closes share menu.
- Phone header: brand mark hidden on compact widths and symbol
  column sized for the five visible controls, so Arabic RTL header
  never clips the logo/symbol mid-word.
- Docked watchlist GOLD subtitle ellipsizes before the remove
  button instead of running under it.

## v0.24.1 — dual-surface polish (2026-12-21)
- Layouts/shortcuts panels contained on phone + desktop EN/AR
  (no clipped titles, readable layout-name input); Layouts header
  icon visible on phone; single Download button in share menu.
- Split second pane opens at realtime with visible symbol/interval
  label; timeframe/Indicators controls stay over the primary pane
  and visible while the watchlist is docked.
- Watchlist "Other" section for fiat/stable/unknown pairs (crypto
  majors only under Crypto); % column wraps instead of truncating.
- Arabic header/footer no truncation; timezone label in the time
  axis row clear of volume; Esc closes search after starring.

## v0.24.0 — desktop batch: layouts, split, shortcuts, share, watchlist (2026-12-21)
- Saved named layouts (up to 20; symbol(s), timeframe, chart type,
  indicators, CLATS, drawings visibility) persisted locally and
  synced additively; rename/delete/switch; export includes layouts.
  2-chart split side-by-side on desktop/landscape with independent
  symbol/timeframe per pane and per-symbol drawings; phone shows
  the first chart with the layout switcher. Drawings are never
  deleted or paywalled by layouts.
- Desktop keyboard shortcuts (/ search, 1-9 timeframes, tool keys,
  Delete, Ctrl/Cmd+Z undo, Ctrl/Cmd+D duplicate, Esc, ? help
  overlay EN/AR); never fire while typing in a field.
- Snapshot share: copy image, download PNG, or OS share sheet;
  footer stamps symbol/timeframe/capture time/URL, layout name and
  honest GOLD-perp/token labels; share link carries split panes +
  layout name (view only, no account data).
- Watchlist: Gold & dollar / Crypto / Other sections, sort by
  % change or name, sparklines from real last-24 hourly closes,
  docked column option at wide widths; cap stays 50, stated.

## v0.23.3 — R:R summary always visible on phone (2026-12-20)
- Root cause of the v0.23.2 live-audit FAIL: real phone plot is
  ~296px CSS, where the full R:R summary fits neither side of a
  mid-chart entry. Summary now picks the longest variant that fits
  around the entry anchor (full / R:R + % / R:R) and is always
  shown while the anchor is on-plot, prioritised over
  Entry/Target/Stop labels. Anchored, zero displacement.

## v0.23.2 — R:R label at minimum width (2026-12-20)
- Position R:R summary label flips to the side of the entry anchor
  it fits on, so it stays visible at minimum box width on phone
  instead of crossing the price axis and being hidden. Anchored,
  zero displacement; genuinely off-plot labels still hide.
- Position labels clear the selection handle; desktop accessibility
  labels say click instead of tap on fine pointers.

## v0.23.1 — dual-surface polish (2026-12-20)
- Position boxes get a minimum 10-bar time span (no invisible
  zero-width box); tapping position labels reselects; position
  labels hide instead of sliding under the tool rail.
- One-tap drawing alerts (trendline/horizontal line) now offer an
  Undo toast, same pattern as deletion. Alerts remain tab-open only.
- Drawing style toolbar: primary actions fit without horizontal
  scroll on phone, alert note fully visible, desktop sheet
  width-constrained instead of full-width bottom sheet.
- Zoom controls anchor to the main pane (never over RSI pane);
  Go-to-realtime sits above them, never covering.
- Tool tile labels no longer wrap mid-word; Arabic expiry label and
  footer clipping fixed; toasts stack cleanly; desktop OHLC pill
  shows full text; pointer-aware click/tap hint wording EN/AR.

## v0.23.0 — "Your drawings stay" (2026-12-20)
- Long/short position drawing tool: entry/target/stop zones with R:R
  and % labels anchored to data; drag-draw on phone, click placement
  on desktop; counts as one of up to 500 drawings per symbol.
  Analysis only — no order placement, no profitability claim.
- Trendline-touch alert now follows the line's value at the current
  time (previously a static snapshot); RSI-cross alert (custom
  period/threshold/direction) evaluates while that symbol's chart is
  open. Alerts remain tab-open only — no server/push alerts.
- Overlay discipline: quick-start hint compact + dismiss-forever,
  expanded drawing style sheet capped (no longer ~40% of phone
  chart), zoom controls hover-reveal on desktop and compact on phone.
- Indicator settings depth: per-instance collapsible settings, price
  source (close/open/high/low/hl2/hlc3) for EMA/SMA/Bollinger/RSI/
  MACD, reset to defaults; validated, persisted and synced.

## v0.22.3 — symbol/timeframe reselect defect fix (2026-12-20)
- Re-selecting the current symbol (or active timeframe) no longer
  blanks the chart: it is now a data no-op that just closes the
  sheet. Previously candles were cleared but the feed effect, keyed
  on symbol/interval, never re-ran, leaving one live candle with a
  mismatched price axis. Found by the Phase A head-to-head scorecard.

## v0.22.2 — positioning correction (2026-12-20)
- Founding vision corrected: alternative to TradingView free-plan ads, usage limits and drawing restrictions; international audience, Arabic+English today, more languages planned, not yet a complete replacement. Meta/docs/invite framing updated; drawings up to 500, never unlimited.

## v0.22.1 — pages.dev canonical (2026-12-20)
- og:url now https://chartedlife-charts.pages.dev/ (Cloudflare Pages primary; GitHub Pages kept as backup).

## v0.22.0 — crypto breadth (2026-12-20)
- Searchable Binance spot catalog: exchangeInfo fetched browser-direct
  on first search open, cached 6h on device; USDT/USDC quotes and
  TRADING status only. 24h ticker quoteVolume merged best-effort:
  under ~$100k/day gets a low-liquidity badge (EN/AR), under ~$10k/day
  is filtered from fuzzy results but exact ticker matches still show
  badged; unknown volume is never labelled. Catalog failure keeps
  curated builtins + typed-pair validation and the sheet says so.
- Curated builtins expanded 5 -> 40 (36 spot majors + GOLD perp +
  PAXG + XAUT + DXY); Popular list capped at 14. English/Arabic
  aliases preserved and extended for curated majors.
- XAUT (Tether Gold) added as a labelled token, not spot XAUUSD, and
  deliberately unverified in code: first tap validates the pair
  against Binance before switching/watchlisting. No live claim.
- Prices format at each pair's tickSize precision (catalog
  PRICE_FILTER) on axis/OHLC/header/Pulse/search/watchlist, with
  magnitude fallback before the catalog loads.
- Share links accept USDC pairs; XAUT share footer token-not-spot.
- Sentinel blocker fixes (same version, pre-release): gold-proxy
  not-spot note persists after validation and beside live prices in
  symbol line/search/watchlist (EN/AR, XAUT checked variant); share-link
  landing validates unverified pairs/XAUT and watchlist add is gated
  until it passes; low-liquidity badge also on header, chart symbol
  line and Pulse; stale saved catalog labelled in search and a failed
  catalog fetch retries on search reopen; LegalPanel discloses
  tokens/catalog/low-liquidity; Arabic ال variants for new aliases.

## v0.21.1 — chevrons removed (2026-12-20)
- Edge chevrons and tap-to-fit deleted entirely: finger during zoom/analysis could hit them and reset chart position. Off-screen/hidden counts remain in CLATS panel only. No replacement chrome.

## v0.21.0 — batched quiet pack (2026-12-20)
- Pulse collapsed to one row (price/change/LIVE/toggle, distance
  only when near); tap expands mood/session/strongest/weakest/FX.
- Smaller zoom trio/cursor tile, OHLC ellipsis clear of CLATS
  labels, Arabic footer wraps instead of clipping.
- Time axis labelled with device timezone (Kuwait GMT+3 when
  Asia/Kuwait); candle countdown labelled with clock glyph.
- Sync revision guard: push refuses overwriting newer cloud rev
  (concurrent devices), conflict surfaced; storage-full surfaced.
- Tick watchdog: 20s no tick on open socket -> reconnecting +
  reconnect, never frozen LIVE.
- README stale claims fixed (version, drawings per symbol up to
  500, alerts/sync shipped tab-open only).

## v0.20.10 — chevron tap-fit reliable (2026-12-20)
- Live v0.20.9 placement PASS, tap-fit FAIL: click-only chevron
  could be swallowed by canvas gesture/overlay stacking (z16 under
  control-bar/panels, span as tap target).
- Fit now fires on pointerdown with stopPropagation (canvas never
  pans/deselects), click kept as idempotent fallback; z-index 38
  (above canvas/pills, below panels), explicit pointer-events:auto
  + touch-action:manipulation, 56x44 hit, span pointer-events:none.
- Gesture brightening also on zoom buttons via zoomBy markGesture.

## v0.20.9 — chevron placement clear zones (2026-12-20)
- Placement audit FAIL v0.20.8: top ▲ hidden behind 15m/Indicators
  pills, bottom ▼ overlapped Zoom+ circle, gesture clarity unseen.
- Top chevron now 64px below plot top (clear of control pills),
  shifted left of price axis; bottom chevron lifted to priceH-104
  (above zoom/realtime row and volume edge, no overlap).
- Opacity idle .45 -> .55, gesturing .95 with stronger backing pill
  so the gesture state actually reads on phone.

## v0.20.8 — kill the pill: edge chevrons only (2026-12-20)
- Founder: merged pill still distraction, not premium. Team 5/6
  (Verity dissent preserved): delete pill + count dot + 4s timer
  entirely.
- Off-screen CLATS marks: faint ▲n top / ▼n bottom chevrons at
  plot edge (clear of LIVE/price axis), clearer during gesture,
  44px hit area, tap = Fit. Hidden-label + off-screen counts now
  a line in the CLATS panel only EN/AR; legend-once teaches ▲▼.
- Idle chart: price, marks, direction whisper — nothing talking.

## v0.20.7 — quiet chart: legend once, one merged pill (2026-12-19)
- Founder: R/S legend bar + off-screen fit + hidden-labels chip are
  screen distractions. Team unanimous: teach once, indicate silently.
- CLATS legend shows only on first activation; dismissal (or 8s
  auto-hide) persisted in localStorage across symbols/sessions;
  x is hit-testable above canvas (was pointer-events:none, taps fell
  through to marks). Explanation moved into the CLATS panel EN/AR.
- Off-screen marks + hidden labels merged into ONE pill: expanded
  after pan/zoom, collapses to a small count dot after ~4s idle,
  tap dot expands, tap expanded fits (when off-screen marks exist).
  Separate top off-screen button and bottom canvas chip removed;
  pill sits top-left, never under zoom controls.

## v0.20.6 — hline label anchored to time; body drag pans (2026-12-19)
- Founder video v0.20.5: full hline label Centre stayed
  screen-centred while time panned (not attached to chart), and
  dragging the chart grabbed the selected line, changing its price
  46984 -> 44736 unintentionally.
- Both/left/right hline label now anchored to the anchor TIME x:
  Left/Centre/Right is text alignment around that point, moving
  with the candles on time pan/zoom, exactly on price. Segment
  label stays span-relative. Price tag anchored opposite the
  label at the same anchor point (centre: below line); CLATS hline
  label anchored to mark time; handle at exact anchor x.
- Full/extend hline body drag now pans the chart and never
  changes price; only handle drag moves price. Segment body drag
  still moves the segment; text/rectangle body drag unchanged.

## v0.20.5 — horizontal line extent options (2026-12-19)
- Founder: hline text still same; line should extend right full,
  left full, or be a short segment per user requirement.
- Docked sheet Extend row for hlines (EN/AR): Full both ways
  (default, legacy), Extend left (left edge to anchor), Extend
  right (anchor to right edge), Short segment (between two time
  anchors; choosing it creates anchor..+20 candles, endpoints drag
  horizontally with price locked, body drag moves the segment).
- Label L/C/R is relative to the painted span, always-show and
  attached above the line; hit test respects the extent; alert and
  distance price unchanged. Additive `hlineExtent` field, validator
  normalizes segment price/order, legacy drawings default both.

## v0.20.4 — user drawing label always visible (2026-12-19)
- Live v0.20.3 audit: movement PASS all pan/zoom, but an hline
  label was invisible Left/Centre/Right after Save until the line
  was dragged; only its price tag showed. Root cause: anchored
  label selection could hide the user label (priority 4) behind a
  higher/equal label or the hidden-count chip obstacle, and
  input-order painting let later labels/the chip cover it.
- Fix: user tool labels and text drawings are `alwaysShow` at top
  priority (6) — never hidden by their own price tag, another
  label, or a UI obstacle — and paint last, after the chip, so
  the label renders immediately on the Save redraw with no drag.
  Lower-priority labels overlapping it still hide (counted);
  zero-displacement anchoring from v0.20.3 is unchanged.
- Tests: alwaysShow survives price-tag/CLATS/chip overlap at
  Left/Centre/Right anchors; two alwaysShow labels both show.

## v0.20.3 — labels attached to chart/tools: zero displacement (2026-12-19)
- Founder video review: marked text levels and CLATS text levels
  still moved during pan/zoom. Root cause: system labels were
  deconflicted in screen space (19px gap layout + S/R clustering +
  duplicate merging + edge clamps), so shown labels sat away from
  their price and reshuffled as neighbours entered/left.
- Literal fix: every label (user level text/price, text drawings,
  CLATS level/zone, Fibonacci) is painted exactly at its anchor —
  priceToY(price) plus a constant offset, x from its tool — with
  the identical pan/zoom transform as candles/lines. The label
  layout/cluster/merge machinery is deleted; overlap is resolved
  only by hiding lower-priority labels (deterministic priority,
  then input order) and counting them in the "+N labels hidden"
  chip. No leader lines, no clamping, no sticking at plot edges.
- Tests: anchor y == priceToY(price)+offset for shown labels,
  pan-translation invariance (same shown set, exact delta),
  overlap hides instead of shifting. Live phone audit still owed:
  pan/zoom with CLATS on — labels must move only with their lines.

## v0.20.2 — label stability: user labels anchored, CLATS never reshuffles (2026-12-19)
- Root cause: one shared label queue — a large user text size inflated
  the global label gap and spread every CLATS label; live-price focus
  reshuffled which labels survived on each tick/pan; selection changed
  priorities. Now user labels (level text + price) anchor exactly to
  their drawing, drawn on top, never deconflicted against CLATS;
  CLATS/Fib labels deconflict only among themselves at a fixed 19px
  gap with deterministic order. Pan/zoom moves labels only with price.
- Horizontal-line label defaults to the right, with its tool.
- Text drawing top clamp relaxed (104px -> 20px) so it stops sticking
  while panning. Live phone audit still owed.
- Adjustment UX (live audit): label-text sheet compact while editing
  (action row hidden, max 42dvh, live preview visible), Save closes
  the sheet, text-size −/+ 1px step buttons beside the slider,
  tapping label glyphs selects/drags the drawing (label hit box),
  text handle hit-test matches the drawn handle with a 34px radius
  (misses previously panned the chart).

## v0.20.1 — live-audit fixes: EMA/Volume, Arabic Pulse, distance (2026-12-19)
- EMA50 into Volume: overlay indicators are now clipped to the
  price pane in data space (`polylineBandPaths` cuts segments at
  the pane edge with interpolated crossings) before stroking, so
  no canvas clip state can let them paint into Volume. Drawings,
  CLATS overlay and draft preview also paint inside a price-pane
  clip (they previously had only the outer plot clip, so a gold
  trendline/channel/fib diagonal could cross Volume the same way);
  vline and the last-price line stop at the price pane.
- Arabic Pulse overlap: RTL chips no longer shrink below their
  nowrap contents (`flex:1 1 0` removed); chips size to content,
  truncate inside, strip wraps — identical EN/AR. Session and
  distance chips capped/truncating.
- Distance chip "AUDIT:32.6" missing space: the whitespace text
  node between flex items is dropped by layout; chip now uses
  flex gap, spacing correct EN/AR.
- Tool rail stays physical-left in Arabic by design (chart chrome
  LTR, v0.16); pinned explicitly so it cannot drift mirrored.
- Not visual proof: no headless renderer here; live phone audit
  EN/AR after deploy remains the verification.

## v0.20.0 — comprehensive audit fix pack + ideas 1-4 (2026-12-19)
- Audit fixes: text drawings measured/clamped full-visible with
  handle clear of glyphs; overlay indicators clipped to price
  pane (EMA50 no longer escapes into volume); LIVE/price/countdown
  tags inset from edge; sheet sticky heads + bottom safe padding;
  phone brand restored (only duplicate price line hidden); 44px
  stars/footer/rail/zoom targets; distinct tools icon + fib icon;
  rail distributed; legal scroll resets on Privacy/Terms switch;
  Arabic panels mirror, Volume translated; OHLC wraps; denser
  deconflicted date axis; Pulse reserved height (no replay jump);
  profile close clear of CLATS row; CLATS labels/legend below pills.
- Idea 1: "Alert me here" in docked sheet + CLATS card creates a
  touch price alert at the line/zone edge (tab-open honesty kept).
- Idea 2: London/New York session shading (DST-aware, toggle in
  profile, on by default) + Pulse session status with next open
  in Kuwait time.
- Idea 3: Pulse nearest-level distance (your drawings + CLATS
  zones), descriptive only.
- Idea 4: search recents, GOLD first in Popular, Arabic aliases
  (الذهب/بيتكوين…) resolve to symbols.
- Sentinel REVISE fixes: unlisted SILVER/OIL search aliases removed
  until listed; trendline "Alert me here" uses the line's price at
  the latest candle as a disclosed static snapshot (button shows
  the price; rectangle/CLATS note names the top/bottom edge used);
  session shading disclosed EN/AR "Weekdays only — public holidays
  not included" (profile sub-label + Pulse title); distance chip
  says "at this level" and truncates long labels; identical touch
  alerts are deduped with a notice.
- Not visual proof: no headless renderer here; live phone audit
  EN/AR after deploy remains the verification.

## v0.19.7 — search results visible, Synced label removed (2026-12-19)
- Founder-reported: typing in search showed no results. Root
  cause: phone header `overflow:hidden` (v0.19.3/v0.19.5) plus
  header backdrop-filter containing block clipped the fixed
  results dropdown at the header's bottom edge, behind Pulse.
  Header clip removed (flex budget already cannot overflow);
  results now layer above Pulse/chart with dim backdrop,
  max-height scroll and 48px tappable rows, phone EN/AR.
  Outside-tap/Escape/cancel close unchanged.
- "Synced" indicator near the profile button removed (also
  Syncing/paused labels). Only a real sync failure shows, as a
  full-width tap-to-retry bar under Pulse.

## v0.19.6 — CLATS in profile, Draw style pill removed (2026-12-19)
- Founder-directed: tapping a drawing tool no longer makes a
  "Draw style" pill appear beside CLATS. Pill and its style panel
  removed; styling lives in the docked sheet on the selected
  drawing (pre-styling the next drawing is gone).
- CLATS pill removed from the control bar. CLATS now opens from
  the profile menu: gold ✦ row with Premium badge, beta-free
  note and active dot when marks/Ask marks are showing; it opens
  the same CLATS panel (on/off + Ask CLATS unchanged, share-link
  clats=1 unchanged). First-run CLATS hint opens the profile menu.
- Share panel no longer overlapped by CLATS/Draw style pills:
  control bar keeps only timeframe + indicators; share panel
  layered above the control bar and width-capped at phone size.

## v0.19.5 — header flex root-cause fix (2026-12-19)
- Replaced fragile phone header grid (auto track + max-content
  profile + legacy min-widths) with explicit flex: symbol absorbs
  slack, search/watchlist fixed 44px, Sign in fixed full-text.
  App/top-stack/content width capped at 100%, canvas max-width.
  Duplicate symbol price line hidden ≤480px (Pulse shows price).

## v0.19.4 — collapsed search width (2026-12-19)
- Root cause of Sign-in clipping: collapsed search box kept
  min-width 180px at phone width. Now fixed 44px, input hidden.

## v0.19.3 — phone header clip fix (2026-12-19)
- Header grid fixed at phone width: Sign in fully inside screen
  EN/AR, symbol ellipsises, search/watchlist fixed 44px.

## v0.19.2 — footer button clip fix (2026-12-19)
- Footer language button fully inside the viewport EN/AR (was
  bottom-clipped); footer min-height/padding corrected.

## v0.19.1 — live-audit fixes (2026-12-19, local, not yet deployed)
- H-line label positions exact: Left clear of rail+selection handle,
  Centre = true visible-plot centre, Right near the axis; baseline
  above the handle so it never covers the text.
- LIVE pill / price / countdown de-stacked into separate axis boxes;
  control bar inset clear of the price axis so LIVE never sits under
  the CLATS button; axis labels skip the whole stack.
- Header/footer no longer clip Sign in / language button at phone
  widths EN/AR; time-axis labels width-aware deconflicted after pan.

## v0.19.0 — drawing UX + audit polish (2026-12-19, deployed Pages run #76)

Core fixes from Founder live feedback:
- CLATS explanation opens only on a deliberate tap (<6px movement);
  drags/pans starting on a mark never pop it, dismissed marks stay
  silent for the session (tap again to reopen), card hides while
  dragging a drawing.
- Text/labels: real text size slider 11–36px (live), Sans/Serif/Mono
  system fonts, bold; labels on every tool (e.g. "4H support" on a
  horizontal line) with Left/Centre/Right position. Additive fields;
  old drawings and sync unchanged.
- Fill transparency is a draggable slider with live preview under
  the finger (0–60%), replacing percentage chips.
- Style box is now a bottom-docked sheet (collapsed row + expand),
  dimmed and touch-transparent while dragging — it never sits beside
  the drawing fighting the finger.

Audit polish:
- Tools panel: icons on every tool, no truncated labels, 36px+
  favourite stars, even grid.
- LIVE/price pill clamped inside the axis; more time-axis labels.
- Profile panel scrolls (language/legal reachable), feedback pill
  on-palette gold; header ChartedLife brand mark, sign-in label
  stays visible; pulse chips pill-shaped; Arabic control bar and
  pulse/FX rows no longer clip or leave dead space; toast clear of
  the legend; OHLC clear of the Draw-style pill; replay date styled.

## v0.18.2 — first-run hint placement (2026-12-19)
- Hint is now a floating card above the footer: fully visible and
  dismissible at phone width EN/AR, never under the chart toolbar.

## v0.18.1 — phone-audit fixes (2026-12-19, deployed Pages run #74; hint still overlapped)
- First-run hint row no longer overlapped by the chart toolbar at
  phone width (EN/AR); tools-panel favourite stars no longer clip
  at the panel edge.

## v0.18.0 — Tier A + B improvement pack (2026-12-19, deployed Pages run #73)

Trust & first impression:
- Visible sync status outside profile (syncing/synced/paused) with
  tap-to-retry on failure, EN/AR.
- Alerts panel says checking is paused while the ticker stream is
  reconnecting; nothing fires on stale prices.
- One-time dismissible first-run hint (Draw · CLATS marks · Sign in
  to sync), EN/AR, never shown again after dismiss.
- Privacy policy now covers the beta feedback form (data, Google
  processing, quote consent, deletion) and softens the row-level
  security claim to accurate wording.
- Version moved from footer to profile panel; footer keeps
  charting-only / GOLD-perp. Drawings copy corrected everywhere:
  no 30-drawing cap, up to 500 per symbol (never "unlimited").

Feature depth:
- Timeframes: 3m, 30m, 2h, 6h, 12h, 1w added end-to-end (feed,
  validation, share links, Ask CLATS, API allowlist) — 12 total.
- History: 1000 bars initially, paginated backfill on pan-left up
  to 5000 bars, view position preserved across prepend/append;
  replay can use all loaded history.
- Indicators: ATR exposed; SMA, Bollinger Bands, Stochastic, ADX
  added — pure series with golden-value tests, search-add catalog
  (9 kinds), settings, sync, 3-pane cap enforced.
- Chart types: candles, line, area, bars, Heikin-Ashi via collapsed
  selector; drawings/CLATS anchors unchanged; replay works per type.
- Drawing object list: every drawing on the symbol with select,
  hide/show, lock, clone, delete; phone-scrollable.
- Favourites: star tools/timeframes/indicators, persisted and
  synced additively, surfaced inside their panels.
- Alert operators: crosses either way, % move from creation price,
  repeat every cross, optional expiry (1h/1d/1w); baseline
  no-instant-fire semantics preserved; old stored alerts validate.
- Replay speeds 0.25x–10x plus jump-to-date within loaded history;
  no future leak at any speed.

Deferred: trendline-touch and RSI-cross alerts (geometry/indicator
alert evaluation needs its own design pass; horizontal-line touch
alerts already exist). All v0.17.1 sync-safety behaviour preserved.

## v0.17.1 — Beta honesty + sync safety fixes (2026-12-19)

- Copy honesty: alerts and guest use are now described as free
  *during beta* everywhere (EN/AR) — the app no longer promises
  free-forever/no-expiry alerts, which would have contradicted the
  future capped free tier and paid advanced alerts.
- Sync safety: initial sign-in sync runs once per account, so an
  hourly token refresh no longer re-fetches and overwrites local
  edits that had not pushed yet; a queued debounced push re-checks
  sign-in state before firing, so edit-then-delete cannot recreate
  the cloud row.
- Delete tombstone: after deleting cloud data, signing back in alone
  no longer re-imports and re-uploads this device copy. Sync resumes
  only after the user next changes watchlist/drawings/alerts/settings.
- One corrupt drawings entry no longer wipes other symbols' drawings
  from sync or export; it is skipped on its own.
- Error boundary: a render failure now shows a calm fallback with
  Reload and Export-my-data instead of a white screen (EN/AR).
- Link previews: proper title/description, Open Graph/Twitter tags
  and a favicon, so shared links look finished. No og:image yet.

## v0.17.0 — Indicator library + CLATS premium pill (2026-12-19)

- Indicators are now a searchable library: search, tap to add an
  instance to the chart (duplicates allowed, e.g. EMA 20 + EMA 200),
  per-instance settings/hide/remove in "On chart". RSI/MACD pane
  instances stack (max 3 panes, 12 instances total). Existing
  on/off settings migrate automatically; sync stays backward
  compatible (additive indicatorInstances, legacy fields derived).
- CLATS gets its own gold premium pill (Premium · Beta free) with
  marks toggle + Ask CLATS inside its panel; removed from the
  Indicators panel. Free during beta, no paywall blocking.
- Beta feedback link in profile (EN/AR).

## v0.16.4 — Ask pill hamza legibility (2026-12-19)

- Arabic pills use font-weight 500 at 15px: 650 synthetic bold at
  pill size merged the hamza of أ into the alef on Android, so the
  Ask pill read اسال while panel title/placeholder (v0.16.3 Noto
  stack) showed اسأل. English pills unchanged.

## v0.16.3 — Arabic hamza font rendering (2026-12-19)

- RTL font stack prefers Noto Naskh Arabic / Noto Sans Arabic
  (shipped on Android/iOS) over system-ui, whose Arabic can render
  أ as plain alef; اسأل now shows its hamza. System fonts remain
  fallback; no layout or behaviour change.

## v0.16.2 — Targeted Arabic live-audit fixes (2026-12-18)

- Pill row and footer keep their outer borders inside the phone
  viewport in EN and AR (Ask CLATS / 15m / language pill no longer
  clip at the edge); no horizontal overflow.
- Ask pill hamza (اسأل) gets vertical room so it renders visibly.
- Replay Pulse keeps USD/KWD, ≈KWD hint, USD Basket and the
  daily-reference/not-DXY honesty note visible during replay
  prompt and running states; REPLAY badge and LIVE restore intact.
- Privacy/Terms English body is LTR inside Arabic pages, so
  sentence punctuation aligns correctly; Arabic headings preserved.

## v0.16.1 — Arabic live-audit fixes (2026-12-18)

- Percent values (Pulse, FX basket, watchlist/search) are LTR
  isolates: the sign leads (+3.86%) instead of trailing in RTL.
- Canvas is forced LTR: replay badge reads REPLAY? (not ?REPLAY),
  widens left instead of overlapping the price chip, time labels
  measure/clamp inside the plot, and date/time axis labels use
  Arabic month names (Latin digits) in Arabic mode. Top price-axis
  label no longer hides behind the pill row.
- Replay Pulse wraps its note to a second line instead of
  collapsing/squeezing; profile close sits at inline-end clear of
  the Plan button with centred option labels; footer copy shortened
  and shrunk on phone so the version never truncates; RTL pills get
  line-height room so the hamza in اسأل never clips.

## v0.16.0 — Arabic RTL (2026-12-18)

- EN/AR toggle in the footer and profile: persisted on device and
  synced additively under settings.language (older clients ignore
  it; invalid values fall back to English). Arabic sets dir=rtl and
  lang=ar on the app and document.
- UI chrome translated: header/search, Pulse + FX note, profile,
  timeframe/indicators/style/plan panels, drawing tools + toolbar
  + settings, alerts, Bar Replay, share, watchlist, Ask CLATS
  panel (quick chips send the English command the rule engine
  parses), notices, and legal headings. Legal body text and CLATS
  analysis text stay English — the binding/analysis wording does
  not silently change.
- Chart canvas unchanged: rail stays left, price axis/zoom right,
  symbols and numbers stay LTR with Latin digits (ar-KW-u-nu-latn).
  Arabic tags get no letter-spacing/uppercase (letter joining).

## v0.15.2 — Rail-top overlay + current-tool icon (2026-12-18)

- While any drawing tool was armed, the top two rail buttons
  (Cursor and Drawing tools) were inoperative: the Draw style pill
  made the pill row wrap and its transparent container grew to full
  width over the rail, swallowing taps — the tools panel could not
  reopen and Cursor could not cancel. The pill container is now
  click-through and starts right of the rail; only pills/panels
  take taps. Panel tap-again deselect works via reopening the panel.
- The second rail button now shows the armed tool's own icon
  (V-Line/Arrow/Channel/Rectangle/Ellipse/Triangle included)
  instead of always Trendline.

## v0.15.1 — Pulse FX note phone wrap (2026-12-18)

- FX note (daily ref · date · not DXY · Frankfurter) no longer
  ellipsizes/clips on phone: it wraps to its own compact second
  line at ≤480px, fully visible at 360px.
- Drawing tools toggle: tapping the active tool again (rail or
  panel, incl. Fibonacci/H-Line/Text) deselects back to Cursor,
  tapping Cursor always cancels the armed tool/draft, and tapping
  another tool switches directly (Trendline -> H-Line without
  deselecting first). ESC also cancels draft + text editor.

## v0.15.0 — Frankfurter Pulse FX reference (2026-12-18)

- Pulse gains one compact FX row from Frankfurter blended daily
  reference rates (no key, commercial-use OK, $0): USD/KWD with
  fixing date, an approximate ≈KWD hint for the hero symbol, and
  our own equal-weight geometric USD Basket proxy (EUR/JPY/GBP/
  CAD/SEK/CHF vs USD, rebased to 100 on first fetch) labelled
  "daily ref · not DXY" in the UI. Never presented as live.
- One request, cached 6h in localStorage; stale cache renders
  labelled "stale"; no cache + fetch failure hides the row —
  no spinners, zeros or invented rates. Strict response
  validation with fixture tests (weekend fixings, basket math,
  malformed payloads).
- CSP connect-src adds api.frankfurter.dev only; privacy page
  discloses the browser request/IP visibility. CoinGecko/CoinCap
  dominance stays out: no $0 commercial-display licence.

## v0.14.3 — Fib drag + toolbar/panel audit fixes (2026-12-18)

- Fibonacci drag-place: the selection toolbar covered the tool
  rail, so taps meant for the rail Fib shortcut (also H-Line/Text)
  hit the toolbar and the tool never armed — drags panned and
  placed nothing, while panel tools worked (opening the panel
  hides the toolbar). Toolbar now clears the rail, price axis
  (LIVE pill) and pill row at every width; buttons wrap so Lock/
  Delete are never hidden in a scroll row. Draft placement also
  uses a ref mirror so a fast drag's release cannot race React
  state, and the release point is authoritative.
- Drawing panel: Delete selected / Clear all row is sticky at the
  sheet bottom, always visible instead of below the fold behind
  the hidden-drawings list.
- Picking: thin lines get a 24px touch radius and the nearest
  candidate wins (shape interiors no longer beat a closer line).
- Fibonacci level labels clamp inside the plot instead of
  clipping under the price axis (seen on 4h).

## v0.14.2 — stacking + header fix (2026-12-18)

- Drawings belong to the symbol, not the timeframe: a drawing made
  on 15m now shows on 1m–1d and vice versa. Legacy per-timeframe
  buckets merge once (dedupe by id) into the symbol bucket, local
  and synced.
- Owner phone audit: Ask CLATS panel no longer clipped behind the
  tool rail or under the pill row; Pulse mood no longer truncates
  on phone; every panel/drawer contained with internal scroll;
  near-opaque panel surfaces and lifted muted-text contrast.

- Drawing-tools panel buttons tappable at all widths: main's
  backdrop-filter creates a stacking context trapping the rail
  below the fixed backdrop regardless of z-index. Backdrop is
  dim-only now; outside tap closes via document handler and a
  capture guard stops it also panning/drawing on the chart.
- Header: explicit columns for all five children (symbol, search,
  Watchlist, profile/Sign in, status) — no avatar/Watchlist
  overlap, no clipped Sign in, guest or signed-in, phone/desktop.

## v0.14.1 — live phone audit fixes + chart view upgrade (2026-12-18)

- Chart view bigger/cleaner/premium (owner: "too small and
  compacted", TradingView phone reference, our dark/gold identity):
  Pulse is one row again (was wrapping to two, ~106px), header/footer
  slimmer, chart full-bleed on phone, page locked to 100dvh (no
  scroll past the chart), calmer background glow/grid, volume 6%,
  RSI/MACD panes 16%/13.5%, fewer wider default candles
  (52 phone / 96 desktop). Chart ≈75% → ≈83% of phone height;
  price pane +13% plain, +20% with both indicator panes.
- Free 2D pan: hold the middle of the chart and move up/down/left/
  right — content follows the finger in both axes (vertical pan
  locks the price window; horizontal-only keeps auto-scale), flick
  inertia that settles (off with reduced motion), two-finger drag
  pans while pinch zooms anchored, trackpad sideways swipe pans,
  price-axis drag scales, time-axis drag zooms, double-tap resets.
  "Auto scale" / "Go to realtime" button returns from any pan.
  Drawings/alerts/replay/CLATS stay aligned (same scale transform).

- Drawing-tools panel taps (Trendline/Rectangle/…) only closed the
  panel: the fixed panel backdrop (z39) covered the tool rail (z20)
  and its sheet, so taps hit the backdrop. Rail raised above the
  backdrop; sheet starts below the pill row, heading visible.
- Indicator toggles looked OFF while EMA/CLATS drew: the toggle is a
  span and rendered inline (no track). Now a real switch. Synced
  settings merge per-field — legacy showEma/showRsi from older
  clients fill gaps only, never clear new indicators; changes made
  while the sign-in fetch is in flight win over that fetch.
- Profile/Sign-in no longer clipped (status dot hidden on phone,
  guest label icon-only on narrow screens); indicators panel ends
  above the footer and scrolls inside; VWAP value moved into the
  EMA legend line (was under the pills); MACD/RSI panes taller
  (min 68px), volume 8%; zoom is one row above the time axis;
  selection toolbar single scroll row with sticky Delete; toast
  below the pill row instead of over MACD/time.

## v0.14.0 — indicators + settings, drawing-tools deep audit (2026-12-18)

Drawing audit (owner-reported Fib/placement/shape issues, every tool
checked one by one):

- Placement fixed: a tap on a two-point tool (trendline, Fib,
  rectangle, ellipse, triangle, arrow, channel) used to place an
  invisible zero-size drawing and return to cursor — only H-Line
  visibly worked. Now press-drag-release places, and tap-tap places
  too (first tap arms the start, hint says so, second tap is the
  end). Fib hint: drag swing start to swing end. Old zero-size junk
  drawings are dropped on load.
- Fibonacci: each level has its own colour (0 red → 61.8 blue →
  100 white), faint tinted bands between levels, dashed swing
  diagonal, optional 127.2/161.8 extensions. Custom settings per
  drawing and for the next Fib: level show/hide, per-level colour,
  labels on/off, extend right, reset. In the floating toolbar
  (Levels) and Draw style panel.
- Shapes (rectangle/ellipse/triangle/channel): background fill with
  custom fill colour + opacity (none/10/18/30/45%), separate from
  border colour/width/style. Toolbar (Fill) + Draw style panel.
  Settings persist and sync with the drawing/style.
- Selection fixes: unselected drawings' endpoints no longer steal
  taps; Fib level lines are tappable (was diagonal only); triangle
  picks by true shape not bounding box; channel interior tappable;
  text pick area matches the text; H-Line drags price-only, V-Line
  time-only (body and handle); switching tools cancels an armed
  draft.
- 4 new engine tests (placement decision, distinct Fib colours,
  validation/degenerate-drop, picking geometry).

Week 2 core: the indicators traders expect, free and unlimited.

- MACD pane (default 12,26,9): histogram bars, MACD + signal lines,
  zero line, last values in the pane label. Sits below RSI when both
  panes are on; each pane takes 13% then, 15% alone.
- VWAP overlay anchored to the UTC day and labelled exactly that —
  crypto and the GOLD perp trade 24/7, so there is no exchange
  session to anchor to; typical price, volume-weighted, resets daily.
- Settings for every indicator: EMA fast/slow periods, RSI period,
  MACD fast/slow/signal, show/hide each. Persisted on device and
  synced additively under `settings.indicators`; legacy
  `showEma`/`showRsi` still read and written so older clients keep
  working. Stored values are validated/clamped per field.
- Indicators panel stays collapsed behind its pill; 44px targets,
  panel scrolls inside the viewport on small phones.
- Replay-safe: MACD/VWAP/EMA/RSI compute on the visible slice only
  (value at bar i depends only on bars up to i; unit-tested), so
  replay can never leak future bars through an indicator.
- 9 new engine tests (MACD seeding/sign/histogram, VWAP weighting/
  UTC reset/zero-volume, settings validation, slice-only proofs).

## v0.13.1 — horizontal overflow regression fix (2026-12-17)

Live re-audit of v0.13.0 rated 6/10: functional fixes landed, but
~80px horizontal overflow dominated (header truncated, Profile and
drawer/toolbar actions off-screen, pills overlapping Pulse).

- Root causes fixed: pills now float below the measured header+Pulse
  height instead of a fixed 114px offset; Pulse strip wraps to two
  lines (strongest/weakest always visible, no hidden sideways
  scroll); header grid columns can shrink (minmax(0,1fr), Watchlist
  icon-only under 380px); drawers/panels capped at 100dvw incl.
  padding; drawing toolbar wraps so Edit/Delete are always
  on-screen; text editor width/clamp match so Cancel is never
  clipped; global overflow-x clip guard.
- Footer one line ("Charting only · GOLD = perp · v0.13.1" + Privacy/Terms, 44px link hit areas).
- Ask CLATS answers open scrolled to the answer top, quick chips
  wrap instead of clipping, duplicate disclaimer removed (answer
  keeps the one disclaimer).
- Profile: Decision Desk entry first (visible, not below fold),
  Delete demoted to a small text button below Sign out,
  "Synced 08:28 PM" without stray period.
- Search error reads exactly "No Binance pair ZZZQQ/USDT found";
  backdrop dim matches other panels.
- Text hint hides while the editor is open; top-left stack
  (OHLC/legend/fit/hint) spaced below the pills row, one line each.
- Replay/picking Pulse strip shows REPLAY state, never "Live";
  picker card clears the legend/fit stack.
- Symbol/timeframe switch clears candles in the same render, so no
  stale-candle flash under the new label; skeleton shows instead.

## v0.13.0 — UI foundation (2026-12-17)

From the full live + code UI/UX audit (`docs/ui-ux-audit-v0122.md`),
before indicators. Chart-first layout, honest labels, one icon
language.

- Blocker: tap-to-fit marks can no longer crush the chart. Fit is
  clamped to the visible candle range (far/stale marks ignored,
  axis never negative), candles clear on symbol switch, and CLATS
  marks recompute per symbol instead of leaking the previous
  symbol's levels.
- Text drawing tool works in in-app browsers: inline editor at the
  tap point replaces `window.prompt` (silently suppressed there).
- Search: full-width with backdrop, Popular label, current symbol
  marked, GOLD alias no longer duplicates as an unverified twin,
  nonsense pairs get a human "No Binance pair X/USDT found" error,
  verified state persists and labels consistently, DXY cannot be
  starred without a feed.
- Pulse is a compact one-line strip: price, live/GOLD-perp state,
  watchlist-average mood labelled 24h, strongest/weakest chips
  coloured by sign (red only when down). GOLD reads "GOLD perp"
  everywhere so the honesty label survives truncation.
- Top stack compacted (header + Pulse strip + pills, Plan demoted
  into Profile, Draw style only when drawing, one-line footer) so
  the chart starts near the top. Countdown lives only in the price
  chip; legend is a small dismissible badge; marks pill is a badge.
- Ask CLATS answers open full-height at the start (no clipped
  preview), numbers use commas consistently, chips are 44px.
- Drawing toolbar: single labelled row, trash icon for delete.
  Panels share one backdrop/close pattern; Legal no longer bleeds
  over Profile; replay status shows once and LIVE hides while
  picking; CLATS off clears Ask marks and never reframes.
- Watchlist/alerts: 24h labels, add-symbol inside drawer, remove/
  delete with Undo, alert price field clears after create.
  Profile shows sync time; Delete demoted below Sign out.
- System: type tokens, 44px hit areas, one SVG icon set
  (rail/share/alerts/replay/search/profile/toolbar), gold reserved
  for brand/selected, responsive canvas (axis 64px at 360px,
  default bars 64/76/90/110 by width, volume 10% / RSI 15% panes
  with labels + RSI value), focus-visible outlines, safe-area
  padding, loading skeleton. Full styles.css consolidation
  deferred (cosmetic only).

## v0.12.2 — replay axis/toast fixes, second attempt (2026-12-17)

- Replay date-axis labels fully above the controls panel. The
  v0.12.1 CSS reserve still clipped live because axis position
  depended on a ResizeObserver chain (CSS shrinks wrap, canvas
  size state follows). The inset now lives in canvas geometry:
  the chart receives the measured panel reserve as a bottom inset
  and draws the date axis deterministically 22px above the panel
  top at any phone size. Share images crop the inset strip.
- Toasts are a true compact bar (full width between rail and price
  axis, max ~2 lines on phone, shorter copy-link text), above the
  date axis and replay panel, clear of zoom controls.
- Replay legend drops ATR so the full text fits phone width
  without ellipsis.

## v0.12.1 — v0.12.0 minor fixes (2026-12-17)

- Replay date-axis labels are fully readable above the controls
  panel: the chart now reserves bottom space measured from the
  actual panel height (it grows when panel text wraps at phone
  width, which is why the fixed reserve failed), and the panel is
  opaque.
- Toasts are a compact bar instead of an oversized circular bubble:
  text wraps normally, clear of the rail and zoom controls, above
  the replay panel during replay.
- OHLC/replay legend is one ellipsised line ending before the price
  axis, never overlapping axis labels.
- Share image button tells the truth per browser: "Share image
  (PNG)" only where file sharing is confirmed, "Download image
  (PNG)" where it is not (e.g. some in-app browsers).

## v0.12.0 — share chart + replay polish (2026-12-17)

- Share chart, free: ⤴ rail button opens a small sheet. Share image
  renders the chart exactly as shown (candles, drawings, CLATS marks)
  to a PNG with a ChartedLife footer — symbol, timeframe, price,
  capture time, site URL — via the phone share sheet where available,
  download elsewhere. Copy share link encodes symbol + timeframe +
  CLATS on/off only (#s=BTCUSDT&tf=15m&clats=1); opening it loads that
  view for anyone, guest included. Drawings, watchlist, alerts and
  account data are never in the image footer or the link. Replay
  captures are stamped REPLAY with the bar date, never passed off as
  live; GOLD images keep the Binance XAUUSDT perpetual not-spot label.
- Replay minor fixes from the v0.11.0 phone check: prompt bar no
  longer covers the LIVE pill; chart reserves space above the replay
  controls so date-axis labels stay readable; price-axis labels under
  the LIVE/REPLAY pill are suppressed instead of overlapped; chart
  labels get wider 19px spacing and vertical-line labels join the
  deconfliction layout; exiting replay restores the exact pre-replay
  viewport/scale; "Alert on touch" is hidden with a paused note during
  replay; alerts drawer leaves a wider backdrop tap target and alert
  rows wrap cleanly.
- Share link/footer logic unit-tested (encode/decode round-trip,
  invalid params, privacy/terms/auth hash coexistence, replay stamp,
  GOLD label).

## v0.11.0 — free Bar Replay (2026-12-17)

- Week 2 daily hook: Bar Replay is free here (TradingView charges for
  it). Tap the ⏪ rail button, tap any candle to start there — or
  start 100 bars back — then play/pause, step one bar either way,
  scrub, and cycle speed 0.5×/1×/2×/5× (bars per second). Exit
  returns to live exactly as before; switching symbol or timeframe
  exits replay first.
- No future leak: replay runs on a snapshot of the loaded bars
  (500 max) taken when you enter. The chart, EMA/RSI/ATR and CLATS
  marks are computed only from bars up to the replay point, the
  price chip and legend show the replay bar with a REPLAY pill, and
  live prices are hidden in search/watchlist/alerts while replaying.
  Ask CLATS is off during replay because it reads live timeframes.
  Your own drawings stay visible; one anchored after the replay
  point simply sits off the right edge until replay reaches it.
- Price alerts pause during replay and never fire on replay prices;
  baselines reset on exit so a move during replay cannot fire an
  alert when you return to live.
- Honest limits: replay covers only the bars already loaded for
  this symbol/timeframe (the controls state the count), ends at the
  latest bar loaded when you entered, and steps whole bars — no
  intrabar tick replay yet. Replay state logic unit-tested (start/
  step/play/end-of-data/speed/slice/alerts-paused).

## v0.10.2 — fewer hidden chart labels (2026-12-17)

- Fixes "+11 labels hidden" at default phone zoom (seen live on BTC
  15m). The old fixed cap of 12 labels was the main cause, and the
  count stayed at +11 while zooming because labels only moved between
  the duplicate-skip and cap-overflow buckets. Now the cap adapts to
  plot height (a phone plot fits ~30 labels at the same legible 16px
  spacing), near support/resistance levels cluster in pixel space
  into one truthful "R ×N · lo–hi" label, repeated OB/FVG/EQL labels
  merge as "FVG ×3" instead of counting as hidden, and off-screen
  levels are no longer counted as hidden (they keep their own
  tap-to-fit pill). Within a priority class, labels nearest the live
  price win; your drawings always show. The chip now counts only
  labels actually withheld at the current zoom and recounts on zoom.
  Label logic unit-tested (adaptive cap, zoom recount, clustering,
  price-distance priority, off-plot exclusion, dense no-overlap).

## v0.10.1 — chart label deconfliction (2026-12-17)

- Fixes stacked, illegible chart labels (seen live on BTC 15m: red
  numerals on top of each other). All chart text labels — CLATS
  support/resistance and zone labels, your horizontal-line prices and
  Fibonacci levels — now go through one pixel-space layout: labels at
  near-identical prices are spread to a minimum spacing, with a thin
  leader line back to the true price whenever a label moved, so a
  nudged label never implies a different price.
- Crowded regions show at most 12 labels (your drawings first); the
  rest are counted honestly in a "+N labels hidden — zoom in" chip
  instead of stacking. Layout recomputes on zoom, resize and symbol
  change. Label layout logic unit-tested (identical/near/far prices,
  cap, plot-height overflow, order stability).

## v0.10.0 — free price alerts (2026-12-17)

- Free price alerts, Week 2 first slice: bell at the foot of the tool rail with
  active count; create crosses-above / crosses-below alerts for the
  current symbol (price prefilled from live price, optional note) and
  touch alerts from your horizontal lines. No 3-alert cap, no expiry.
- Alerts list with pause/resume, re-arm after trigger, delete.
  Evaluation runs on live ticks for the current symbol, watchlist and
  every symbol with an active alert; trigger shows an in-app banner
  (symbol, level, current price) and marks the alert with time/price.
- Honest scope, stated in the panel: alerts fire while ChartedLife
  Charts is open in this browser; no server push yet, a closed tab
  cannot alert. Browser notifications only after explicit opt-in tap.
- Alerts persist on device (guest included), sync additively in the
  cloud record for signed-in users, and are included in data export.
  Crossing logic unit-tested (exact-level landing, baseline/re-arm,
  pause, corrupt stored data).

## v0.9.3 — legal hash routing fix (2026-12-17)

- Changing the hash to #privacy / #terms while already on the page now
  opens the legal panel (hashchange listener; back/forward supported).
  Closing clears only the legal hash and never touches Supabase auth
  redirect hashes.

## v0.9.2 — privacy/terms + export/delete (2026-12-17)

- Privacy Policy and Terms of Use in-app (footer + profile, #privacy /
  #terms links): guest local data, Supabase auth/sync, Binance public
  data, GOLD XAUUSDT perpetual not spot, no financial advice, contact.
- Export my data (JSON download: watchlist, drawings, settings) for
  signed-in and guest users. Delete my cloud data removes the synced
  user_state record and signs out, behind a confirm step; account
  deletion by email request.

## v0.9.1 — toolbar/idle fixes (2026-12-16)

- Drawing toolbar wraps to two rows on phone: Delete always fully
  visible with safe margins. Edit submenus auto-close on selection.
- Extend fixed: trendlines/channel drawn right-to-left now visibly
  extend past the right handle to the chart edge (geometry tested).
- Drawing hint sits in its own strip below the legend, legible.
  Idle footprint shrunk: compact legend/off-screen chip; LIVE pill
  moved into the price axis above the price tag, never under zoom.
- Ask CLATS: Expand opens at the latest answer start, header never
  overlaps, explicit Collapse returns to the answer bar.
- Hide shows an Undo toast; hidden list shows kind/price/color/lock;
  Tools sheet scrolls. Locked drawings cannot be deleted (plain
  message; Clear all keeps locked drawings). Label safe areas for
  rail/axis; zoom buttons smaller and translucent.

## v0.9.0 — drawing toolbar + phone patch (2026-12-16)

- Tap a drawing: floating toolbar appears near it — color, width,
  line style, clone (offset copy), lock, hide (recover in Tools),
  extend-right, edit text, delete ✕ with Undo toast. Style edits the
  selected drawing only; top Style pill with nothing selected edits
  the next-drawing default and says so. Locked drawings cannot move
  or reshape; lock/hide survive reload and sync. Handles show on the
  selected drawing only. Ctrl/Cmd+D clones, Esc deselects.
- Phone patch: Indicators panel stays inside the viewport with fully
  tappable toggles; every panel has a ✕; Ask CLATS collapses after
  every answer (including no-marks); off-screen CLATS marks show a
  tap-to-fit chip; legend sits clear of the Ask bar, wraps instead of
  truncating, and matches the current mark type; drawing hint says
  tap vs drag per tool; unverified search pairs cannot be starred
  before checking; CLATS labels deconflict further (same-label dedupe).
- CLATS marks keep their reason card only — no toolbar, still
  analysis only, no direction/entry/target.

## v0.8.2 — CLATS/search hardening (2026-12-16)

- CLATS labels stagger both ways below the OHLC pill with legibility
  backing; near-duplicate levels (within 0.15%, same side) merge into
  one zone label. Persistent R/S/dashed legend chip while marks show.
- Ask CLATS: each question replaces the previous mark set (no silent
  stacking across questions/timeframes), header provenance matches the
  marks, and the panel collapses after an answer so marks are visible.
  Indicators toggle reflects Ask marks; turning it off clears both.
  Clearing marks resets the price scale to auto.
- Search honesty: typed pairs are labelled "Not verified — tap to
  check on Binance" until validated on tap; no-verified-match and
  no-results states. Never shown as "Binance live" before checking.
- LIVE/feed pill beside the axis price tag (honest by feed status);
  Pulse loading text no longer truncates mid-word; Ask chips fade at
  the scroll edge, shorter placeholder; time axis shows the date when
  the day changes. CLATS toggle now syncs with account settings.

## v0.8.1 — CLATS hardening (2026-12-16)

- Ask CLATS: support-only questions answer support below price (never
  resistance instead); resistance-only and both likewise. Arabic
  دعم/مقاومة/تحليل كامل keywords. Unknown symbols and unsupported
  timeframes are echoed back, not silently substituted. Answers start
  with symbol/timeframe/as-of; panel states rule-based, not AI.
- Race guard: switching symbol/timeframe mid-ask discards the late
  reply and clears Ask marks/meta. Toggle + Ask marks deduped.
- CLATS labels: collision-nudged, capped, kept inside the right edge
  clear of price tag/zoom; legend in Indicators panel. Copy keeps label.
- Pulse mood no longer truncates; Live/feed status shown near price.

## v0.8.0 — Ask CLATS chat (2026-12-16)

- Web: Ask CLATS button opens a chat beside the chart. Type a request
  such as "4H support and resistance", "trendlines on 1D", "draw a
  channel", "order blocks and FVG on 15m" or "full analysis". CLATS
  answers in plain words and draws the marks on the chart.
- Only chart and trading-analysis requests are answered. Other
  questions get a polite refusal and examples. Buy/sell, entry, stop and
  target questions are refused; CLATS only describes the chart.
- Requests can name any of 1m, 5m, 15m, 1H, 4H, 1D. Candles for other
  timeframes are fetched (closed candles only) and reused until the next
  candle closes. A full analysis reads 1D, 4H, 1H and 15m.
- `clats-core`: `analyzeLines` adds trendlines (through confirmed swings,
  kept only while no candle has closed through them) and parallel
  channels. `parseAsk`, `quickReply` and `answerAsk` turn a request into
  marks and text. Rule-based and offline: no language model, no API key.
- Chat marks are labelled with their timeframe, can be tapped and copied
  like other CLATS marks, are cleared on symbol change and are never
  saved or synced.

## v0.7.0 — CLATS Phase 1 marks (2026-12-16)

- `clats-core`: S0-S2 ported as pure functions (`analyzeChart`):
  confirmed swings, ATR, structure (BOS / CHoCH), order blocks,
  fair value gaps, equal highs/lows liquidity and support/resistance
  levels. Reads closed, gap-free candles only; deterministic ids.
- Every mark has a plain-words reason and a status: fresh, tested or
  broken. Broken zones fade, then drop after 10 candles.
- Advice-only: no direction, entry, stop, target or score. A test
  fails if any label or reason uses trade words. Stage 3 stays off.
- `chart-engine`: drawings gain `source`, `locked`, `extendRight`.
  Saved drawings stay the user's own: stored CLATS drawings are dropped.
- Web: Indicators → CLATS marks toggle (off by default). Marks draw on
  their own layer under your drawings, can't be dragged, recompute on
  each candle close and are never saved or synced. Tap a mark for why
  it was drawn; Copy to my drawings makes an editable copy.

## v0.6.0 — L2 sync core (2026-12-16)

- Supabase `user_state` table with row-level security: each user
  can only read/write their own row; anon has no access.
- On sign-in: cloud state loads, or first time this device's
  watchlist/drawings/settings import to the account.
- Changes sync debounced; guest/local use unchanged offline-first.
- SQL: `supabase/l2-sync.sql` (run once in SQL Editor).

## v0.5.2 — Watchlist persistence fix (2026-12-16)

- Reload now loads the saved watchlist for the active identity
  (guest, local profile, or Google user) instead of always guest.
- Identity change carries current list over first time, then
  each identity keeps its own saved list on this device.
- Cloud sync across devices remains L2.

## v0.5.1 — L1 cloud auth UI (2026-12-16)

- Continue with Google + email magic link via Supabase Auth,
  session restore, sign out. Guest/local profile unchanged.
- Publishable key only; RLS protects data in L2 sync phase.
- CSP allows exact Supabase origin + Google accounts form action.
- Sync of watchlist/drawings/layouts is L2, not claimed yet.

## v0.5.0 — real gold market feed (2026-12-16)

- GOLD now uses Binance's XAUUSDT perpetual (USD-M futures, launched
  Jan 2026) instead of the PAXG token. It tracks gold closely but is a
  perpetual contract, not spot XAUUSD, and trades 24/7 incl. weekends;
  labelled as such everywhere.
- Futures REST (fapi) and /market routed streams (fstream) for klines
  and watchlist tickers; spot pairs unchanged. CSP connect-src updated.
- Default watchlist: XAUUSDT replaces PAXGUSDT. PAXG stays available.
  Search "gold", "xau" or "xauusd" finds both.
- Drawings are stored per symbol, so PAXG drawings stay on PAXG.
- DXY still not connected: no free feed licensed for public display.

## v0.4.5 — Pulse strip fits portrait (2026-12-15)

- Pulse cards shrink (min-width:0, flex-basis:0), hero price scales
  with viewport, labels ellipsis instead of overflowing right edge.

## v0.4.4 — Charted Pulse (2026-12-15)

TradingView-inspired (adapted, not copied): chart as hero, quiet
chrome, semantic color, live numbers. Our signature: Charted Pulse
one-glance strip — hero price, watchlist mood (Risk-on/Balanced/
Risk-off from live 24h changes), strongest/weakest watchlist chips
tap-to-switch. Honest live data only; no prediction claim.

## v0.4.3 — lively canvas background (2026-12-15)

- Chart canvas itself paints deep-navy gradient with gold/teal/blue
  ambient glows (v0.4.2 frame gradient was covered by opaque canvas).
- Candles, axes, drawings unchanged.

## v0.4.2 — lively chart area (2026-12-15)

- Chart frame: gold/teal/blue ambient gradient inside chart area,
  premium-calm to lively; candles/axes unchanged.
- Panels offset clear of drawing rail.
- Fibonacci rail button labelled Fib instead of ambiguous glyph.
- Loading text only before first candles paint.

## v0.4.1 — best-site inspired polish (2026-12-15)

Inspiration: TradingView fixed chart centre/permanent tool edges,
Binance color discipline (red/green only for direction, one gold
accent, near-monochrome dark, tabular numbers, 150ms motion).
Adapted, not copied. No feed/drawing/data changes.

- Motion: panels rise/fade, drawer slides, backdrop fades,
  buttons press-scale, live dot pulses; reduced-motion respected.
- Icons: rail icons brighter with clear gold active state.
- Color: single muted-gold accent system, direction colors reserved.

## v0.4.0 — lively premium background, local profile (2026-12-15)

Owner direction. No feed/drawing/data behaviour changes.

- Background: richer layered gold/teal/blue ambient grading over
  deep charcoal-navy; chart frame with soft depth and gold hairline.
  Catchy, premium, natural, lively — panels stay solid for contrast.
- Sign-in option: local profile by name on this device; watchlist
  saved per profile and restored on sign-in; sign-out returns to
  the guest watchlist. Clearly labelled local-only: no password
  stored, cloud sign-in/sync needs a later backend decision.

## v0.3.10 — header tap-open fix (2026-12-15)

Live phone audit of v0.3.9. No feed/drawing/data changes.

- Watchlist/Plan tap-open unblocked: header controls sit above
  neighbouring layers with explicit pointer events; collapsed
  search container no longer intercepts taps.
- Bright-yellow leftovers removed: premium muted-gold swatch
  palette, toggle knob, and realtime label.
- Go-to-realtime pill moved clear of the zoom stack.
- Version shown in footer for live verification.

## v0.3.9 — solid premium dark redesign (2026-12-15)

Full phone-size UI/UX audit. Glassmorphism verdict: translucency
without separation read as washed-out, not premium. No feed,
drawing, or data behaviour changes.

- Solid premium dark: near-opaque charcoal panels/sheets/drawer
  with hairline borders and soft shadows; no data bleed-through.
  Glass reserved for header and drawer scrim. One muted gold
  accent; bright yellow Plan/realtime states removed.
- Symbol pill can no longer collapse to blank: guaranteed header
  column and minimum width.
- Search dropdown fixed inside the viewport on phone; result
  stars always visible and tappable.
- Rail and zoom tap targets raised to 40-42px.
- Axis/info text contrast raised; EMA colors harmonised to
  blue/gold; background grading unified with chart.
- Plan panel copy is user-facing and honest about parked state.

## v0.3.8 — search tap fix and background contrast (2026-12-15)

Owner feedback after v0.3.7 deploy. No feed/drawing/data changes.

- Fixed search result tap not loading the chart: empty-search
  auto-close no longer fires on input blur before the tap lands;
  outside-tap/Escape auto-close remains.
- Expanded search owns its header row on phone; Watchlist/Plan
  step aside instead of crowding the right side or overlapping.
- Search results panel wider, more opaque, higher contrast.
- Background design: deeper charcoal-navy with stronger warm
  gold/teal ambient light; brighter text, borders, and glass
  surfaces for best contrast and readability.

## v0.3.7 — search and watchlist overlap fixes (2026-12-15)

Owner phone feedback after v0.3.6 went live. No feed, drawing, or
data behaviour changes.

- Collapsed search is only its icon; the hidden input takes no
  space and no longer overlaps symbol/price text.
- Search auto-closes when nothing was typed: outside tap, blur, or
  Escape collapses it back to the icon on the same page.
- Watchlist drawer renders above header and controls with a
  backdrop; sticky header with a large always-tappable close ✕;
  tapping the backdrop also closes it.
- Zoom/reset controls smaller and glassy.

## v0.3.6 — overlap fixes from live visitor check (2026-12-15)

Live browser check at phone size found clipping/overlap. No feed,
drawing, or data behaviour changes.

- Chart info line (price, countdown, ATR) moved clear of the drawing
  rail into a glass pill with ellipsis instead of being clipped.
- Time-axis labels spaced by available width, never under the rail
  or clipped at the price axis.
- Zoom/reset controls smaller and glassy, covering less chart.
- Header tightened on phone: no wrap, no large empty area, symbol
  text ellipsizes instead of pushing controls off.
- Chart frame more translucent so the glass background reads through.

## v0.3.5 — glassmorphism premium background (2026-12-13)

Owner feedback from live phone photo. No feed, drawing, or data
behaviour changes.

- Bottom favorite-timeframe bar removed: timeframe lives only in the
  collapsed top pill, options appear on tap, nothing stays idle.
- Realistic natural premium background: deep layered gradients with
  warm gold, teal, and blue ambient light; glassmorphism header,
  chart frame, pills, panels, drawer, and drawing rail with blur,
  saturation, hairline borders, and soft shadows.

## v0.3.4 — expanding search, overlap fix (2026-12-13)

Owner feedback from live laptop photos plus animated search-bar
reference. No feed, drawing, or data behaviour changes.

- Symbol search collapses to a circular search icon and expands with
  a smooth animation on tap; Escape or selection collapses it again.
  Header stays clean: symbol, search icon, watchlist, Plan.
- Timeframe/indicators/style panels render above the drawing rail
  with correct stacking and offset, fixing the overlap seen live.
- Duplicate symbol line removed; chart gains the space.

## v0.3.3 — premium shell (2026-12-13)

TradingView-inspired, ChartedLife-modified. Owner-approved from an
interactive mockup. No feed, drawing, or data behaviour changes.

- Slim left drawing rail (cursor, tools, Fibonacci, horizontal line,
  text) with grouped sheet on tap, replacing floating buttons.
- Bottom favorite-timeframe bar (5m, 15m, 1h, 4h, 1d one tap) with
  All menu for the full interval list.
- Plan button reserves the Decision Desk place in the header; its
  panel states honestly that implementation is parked until the owner
  says start, with the neutral Shadow disclosure.

## v0.3.2 — collapsed premium controls (2026-12-13)

Owner-approved UI polish from an interactive mockup. No feed, drawing,
or data behaviour changes.

- Timeframe, indicators, and drawing style collapse into compact pills;
  options appear only when the current control is tapped, and selecting
  a timeframe or tool closes its panel immediately.
- Drawing tools move to floating chart buttons (tools + cursor) with a
  grouped bottom sheet; Delete selected / Clear all live in that sheet.
- Glass panels, soft shadows, active-state dots, and reduced-motion
  support; the chart gains the height the three toolbar rows used.
- Panels close on outside tap or Escape and expose expanded/pressed
  state to assistive technology.

## v0.3.1 — hardening (2026-12-12)

Scope approved by the owner in ChartedLife-Exchange
(`20261212-charts-review`, proposal revision 3, `claude-b6da` approved).
No new features; no API gateway changes.

### Part A — CI/CD (owner-uploaded workflows)

- Added `ci.yml`: `npm ci`, typecheck, tests, build on push to `main`
  and on pull requests.
- Added `codeql.yml`: CodeQL for JavaScript/TypeScript on push, PR and
  weekly.
- Replaced `pages.yml`: deployment is manual and owner-triggered only
  (`workflow_dispatch`), guarded to `main` in both jobs, and runs
  typecheck + all tests before upload. Pushes never deploy.
- All workflow actions pinned to full commit SHAs.

### Part B — code hardening

- **clats-core (m5):** `survives()` now requires exactly one result per
  `ChallengeId` — duplicates, missing challenges, or unknown ids never
  survive; any FAIL still kills the hypothesis. Added vitest to
  clats-core with tests (11 distinct PASS survive; duplicates fail;
  missing fails; any FAIL fails; WARN permits survival).
- **Safe local storage (m3):** pure validators in chart-engine for the
  watchlist, drawing style, and drawings, with per-item/per-field
  fallback to defaults. The app validates everything it reads from
  localStorage; corrupt or old-format values cannot crash the app.
- **Feed correctness (M3):** candles carry a `closed` flag (WebSocket
  `k.x`; REST candles whose close time is in the past). Pure
  `mergeCandles(prev, incoming, intervalMs)` merges by open time and
  never overwrites a closed candle with a later partial. On WebSocket
  reconnect, missed candles are refetched from REST and merged.
  Remaining gaps are detected and shown as a "data gap" indicator.
- **Honest documents:** README, SECURITY.md and docs/ARCHITECTURE.md
  now describe the CI/CodeQL setup and the manual Pages release
  procedure, and note that `frame-ancestors` has no effect in a
  meta-delivered CSP.

## v0.3 — symbol search, watchlist, drawing styles and shapes (2026-12-12)

- Top-bar symbol search (built-ins plus any Binance spot pair, validated
  before switching) and a toggleable watchlist drawer; no symbol tabs.
- Drawing colors/widths/line styles, per drawing and persisted.
- New tools: ellipse/circle, triangle, arrow, parallel channel.

## v0.2 — TradingView-style interaction (2026-12-12)

- Candle countdown, anchored pinch/wheel zoom, axis drag scaling,
  last-price line with tick flash, go-to-realtime.
- Drag-draw ready-made tools incl. vertical line and auto Fibonacci;
  tools return to cursor after placing (text included); handles render
  above price labels.

## v0.1 — modern monorepo (2026-12-12)

- React + strict TypeScript web app, typed chart-engine and clats-core
  packages, Node API gateway, CSP, security docs, Dependabot.
- Live BTC/ETH, GOLD via labeled PAXG proxy, DXY honestly not connected.

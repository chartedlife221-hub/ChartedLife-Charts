# TradingView competitor audit — 2026-12-19 (TCL-20261219-012)

Manual UI inspection in Muse browser, Founder account chartedlife221
(plan tier not displayed; behaviour consistent with Basic — inference).
Portrait mobile-form viewport 540x1170, single tab. Nothing saved,
created, posted, traded or purchased in the account. Learn principles
and weaknesses; do not copy code/assets/design.

## Caps (Basic/Essential/Plus/Premium/Ultimate, pricing page USD)
- Charts/tab 1/2/4/8/16; saved layouts 1/5/10/Unlimited/Unlimited
- Drawings/chart 30/Unlimited x4; indicators/chart 2/5/10/25/50
- Price alerts 3/20/100/400/1000; technical alerts none/20/100/400/1000
- AI alerts 5/20/50/100/300; alert duration 1mo/2mo/2mo/Unlimited/Unlimited
- Watchlists 1/Unlimited; symbols/watchlist 30/1000
- Chart types 17/17/17/21/21; historical bars 5k/10k/10k/20k/40k
- Prices monthly: Essential $16.95, Plus $33.95, Premium $67.95,
  Ultimate $239.95. Annual per-month: $13.99/$28.29/$56.49/$199.95.
- Ad-free, custom intervals, technical alerts, webhooks: paid only.
  Real-time data paid add-on per exchange; delayed badges seen.

## Strengths observed
21 chart types listed, deep timeframe/scale settings, favourites on
tools/types/timeframes, 90+ drawing tools + object tree + templates,
400+ built-in + 150K community indicators, Pine ecosystem, alert
operator/trigger/message-placeholder depth, replay speeds 0.1x-10x,
spot XAUUSD + DXY + every asset class, screeners, calendars, news,
community, paper trading, snapshot/share options, autosave cloud layouts.

## Weaknesses observed
Basic strangulation (2 indicators, 30 drawings, 3 price alerts,
1 layout, 1 watchlist/30 symbols, ads, delayed data); gated features
shown then paywalled; persistent Upgrade/sale upsell; AI-alerts-first
dialog adds a step, technical/drawing alerts fully paywalled on Basic;
symbol search persisted Crypto filter hid spot XAUUSD (trap);
mobile toolbar clips/overflows, unlabelled icons, 2-3 taps per tool;
home page dense clutter + broker ads; autosave-on can overwrite layout;
community/invite-only script commercial clutter; replay minute-history
paywalled on Basic. Arabic language exists; RTL quality not tested.

## Not tested
Zoom/pan feel, drawing creation/settings, indicator settings depth,
Pine editor, watchlist panel, replay date depth, RTL rendering,
desktop layout, alert delivery, server-side claims.

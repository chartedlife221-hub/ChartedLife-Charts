import { useEffect, useRef } from "react";
import { makeT, type Language, type TFunc } from "../i18n.js";

export type LegalDoc = "privacy" | "terms" | "trust";

const CONTACT = "chartedlife221@gmail.com";

export function LegalPanel({ doc, lang, onClose, onSwitch }: {
  doc: LegalDoc;
  lang: Language;
  onClose: () => void;
  onSwitch: (d: LegalDoc) => void;
}) {
  const t = makeT(lang);
  const panelRef = useRef<HTMLDivElement>(null);
  // Switching Privacy <-> Terms must open at the top, never inherit
  // the previous document's scroll position (audit defect).
  useEffect(() => { panelRef.current?.scrollTo({ top: 0 }); }, [doc]);
  return (
    <div className="legal-backdrop" role="dialog" aria-modal="true" aria-label={doc === "privacy" ? t("privacyPolicy") : doc === "terms" ? t("termsOfUse") : t("trustTitle")}>
      <div className="legal-panel" ref={panelRef}>
        <div className="panel-head">
          <h3>{doc === "privacy" ? t("privacyPolicy") : doc === "terms" ? t("termsOfUse") : t("trustTitle")}</h3>
          <button className="panel-close" aria-label={t("close")} onClick={onClose}>✕</button>
        </div>
        <p className="legal-updated" dir="auto"><bdi>{t("legalUpdated")}</bdi></p>
        {doc === "privacy" ? <Privacy t={t} /> : doc === "terms" ? <Terms t={t} /> : <Trust t={t} />}
        <div className="legal-actions">
          {doc !== "trust" && (
            <button className="option" onClick={() => onSwitch("trust")}>{t("readTrust")}</button>
          )}
          <button className="option" onClick={() => onSwitch(doc === "privacy" ? "terms" : "privacy")}>
            {doc === "privacy" ? t("readTerms") : t("readPrivacy")}
          </button>
          {doc === "trust" && (
            <button className="option" onClick={() => onSwitch("terms")}>{t("readTerms")}</button>
          )}
          <button className="option selected" onClick={onClose}>{t("close")}</button>
        </div>
      </div>
    </div>
  );
}

function Privacy({ t }: { t: TFunc }) {
  return (
    <div className="legal-body">
      <h4>{t("legalGuest")}</h4>
      <p>You can use ChartedLife Charts without an account. As a guest, your watchlist, drawings, alerts and settings are stored only in your browser on this device (local storage). We do not receive them.</p>
      <h4>{t("legalAccount")}</h4>
      <p>If you sign in with Google or an email magic link, authentication is handled by Supabase. We store your account email and one synced data record containing your watchlist, drawings, alerts and settings, so they follow you across devices. Access is restricted by row-level security policies designed so that only your signed-in account can read or write your record; no system can promise absolute security, so export your data if you want your own copy.</p>
      <h4>{t("legalMarket")}</h4>
      <p>Charts use public Binance market data, requested directly from your browser. Binance may see your IP address as part of serving that data. GOLD is the Binance XAUUSDT perpetual contract — it tracks gold closely but is not spot XAUUSD. PAXG and XAUT are gold-backed tokens, also not spot XAUUSD, and are labelled as tokens wherever they appear.</p>
      <p>Symbol search uses the public Binance spot catalog (exchangeInfo and 24-hour tickers), requested directly from your browser and cached on your device for up to 6 hours. A saved catalog older than that is labelled as possibly out of date until it refreshes. Pairs whose known 24-hour volume is under about $100k carry a low-liquidity badge; pairs with unknown volume are not labelled either way.</p>
      <p>Pulse shows daily FX reference rates (USD/KWD and our USD Basket proxy, not DXY) from Frankfurter, requested directly from your browser; Frankfurter may see your IP address. No account or personal data is sent. These are daily reference rates, not live quotes.</p>
      <h4>{t("legalFeedback")}</h4>
      <p>The beta feedback form (Google Forms, linked from your profile) collects what you submit in it — for example your review, the email you choose to give for the beta record, and any quote you offer. Google processes form responses under its own privacy policy. We use responses to improve Charts and to record beta participation. We will only quote your words publicly if you give explicit quote consent in the form or to us directly; without that consent we do not publish your name, email, or review text. You can ask us to delete your form response by emailing us.</p>
      <h4>{t("legalNotDo")}</h4>
      <p>We do not sell your data, show ads, place trades, or connect to your broker or exchange account. CLATS analysis runs in your browser and describes the chart; it does not tell you to buy or sell.</p>
      <h4>{t("legalControl")}</h4>
      <p>In your profile you can export your data as JSON at any time, and delete your synced cloud data, which removes your synced record and signs you out. To delete your account itself, email us and we will remove it. Guest data is deleted by clearing your browser site data.</p>
      <h4>{t("legalContact")}</h4>
      <p>Questions or deletion requests: <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </div>
  );
}

function Terms({ t }: { t: TFunc }) {
  return (
    <div className="legal-body">
      <h4>{t("legalWhat")}</h4>
      <p>ChartedLife Charts is a charting and research tool. It is not financial advice, not a broker, and places no orders. Nothing here is a recommendation to buy or sell any asset.</p>
      <h4>{t("legalHonesty")}</h4>
      <p>Market data comes from public Binance feeds and may be delayed, interrupted or wrong. GOLD is the Binance XAUUSDT perpetual, not spot XAUUSD, and trades 24/7. PAXG and XAUT are gold-backed tokens, not spot XAUUSD; their prices can differ from spot gold and from each other. Symbols labelled not verified may not be real markets — including symbols opened from a shared link, which are checked against Binance on landing and cannot be added to a watchlist until that check passes.</p>
      <p>The searchable catalog lists Binance spot USDT/USDC pairs in TRADING status, cached on your device for up to 6 hours and labelled when a saved copy may be out of date. A low-liquidity badge means known 24-hour volume under about $100k: prices there can jump or be manipulated, and very thin pairs (under about $10k) appear only on an exact ticker search, still badged. Absence of a badge is not a guarantee of liquidity. Always verify prices with your own broker before acting.</p>
      <h4>CLATS</h4>
      <p>CLATS marks zones and support/resistance and explains its reasoning. It never forces a buy or sell decision — the decision is always yours. Past marks do not predict future prices.</p>
      <h4>{t("legalYourAccount")}</h4>
      <p>You are responsible for your sign-in. You can export your data and delete your synced cloud data from your profile at any time. We may suspend accounts that abuse the service.</p>
      <h4>Drawings and beta lifetime places</h4>
      <p>Drawings are never the paywall. The free plan will always include at least 500 drawings per symbol — the same limit as beta — and drawings you have already made will always stay visible and exportable, whatever plan you are on.</p>
      <p>For the beta lifetime places: full plan means the highest paid ChartedLife Charts plan as launched at paid launch, including every feature in that plan at launch, free for as long as Charts operates, tied to the beta Google account used for the qualifying review, one per person, for the first 100 qualifying honest reviews — positive or negative — in submission order. It excludes third-party data add-ons or pass-through costs, future separate products, and commercial/API use. If the plan is renamed or restructured, you move to the equivalent-or-better tier.</p>
      <h4>{t("legalWarranty")}</h4>
      <p>The service is provided as-is, free during beta, with no guarantee of availability or accuracy. To the extent permitted by law, we are not liable for trading losses or decisions made using this tool.</p>
      <h4>{t("legalContact")}</h4>
      <p><a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </div>
  );
}

const TRUST_ROWS = [
  "trustRowDrawings", "trustRowTools", "trustRowIndicators",
  "trustRowLayout", "trustRowWatchlist",
  "trustRowVolumeProfile", "trustRowAlerts", "trustRowAds",
  "trustRowPhone", "trustRowData", "trustRowPine",
] as const;

/** v0.36.16 measured 2026-12-24 via `npm run perf` on the
 *  production build (PERFORMANCE.json). Rounded KB/ms only;
 *  exact bytes in the changelog. No FPS/memory claim. */
const TRUST_PERF = { js: "287", css: "24", total: "311", ms500: "0.3", ms5000: "1.4" };

/** v0.30.4 Trust & data sources: interface-translated (EN/AR) unlike
 *  the legal body; honest sources, beta terms and comparison. Row
 *  strings are "Feature | TradingView Basic | Charts". */
function Trust({ t }: { t: TFunc }) {
  return (
    <div className="legal-body trust-body">
      <p>{t("trustIntro")}</p>
      <h4>{t("trustDataH")}</h4>
      <p>{t("trustBinance")}</p>
      <p>{t("trustGold")}</p>
      <p>{t("trustXauusd")}</p>
      <p>{t("trustDxy")}</p>
      <p>{t("trustCalendar")}</p>
      <h4>{t("trustAlertsH")}</h4>
      <p>{t("trustAlerts")}</p>
      <h4>{t("trustDrawingsH")}</h4>
      <p>{t("trustDrawings")}</p>
      <p>{t("trustAccount")}</p>
      <h4>{t("trustBetaH")}</h4>
      <p>{t("trustBeta")}</p>
      <h4>{t("trustCompareH")}</h4>
      <p>{t("trustCompareNote")}</p>
      <div className="trust-table-wrap">
        <table className="trust-table">
          <thead>
            <tr><th>{t("trustColFeature")}</th><th>{t("trustColTv")}</th><th>{t("trustColCharts")}</th></tr>
          </thead>
          <tbody>
            {TRUST_ROWS.map((key) => {
              const [feature, tv, charts] = t(key).split(" | ");
              return (
                <tr key={key}><th scope="row">{feature}</th><td data-label={t("trustColTv")}>{tv}</td><td data-label={t("trustColCharts")}>{charts}</td></tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h4>{t("trustPerfH")}</h4>
      <p>{t("trustPerf", TRUST_PERF)}</p>
      <p>{t("trustPerfMethod")}</p>
    </div>
  );
}

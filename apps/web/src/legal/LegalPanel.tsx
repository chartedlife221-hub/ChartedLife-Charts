export type LegalDoc = "privacy" | "terms";

const CONTACT = "chartedlife221@gmail.com";

export function LegalPanel({ doc, onClose, onSwitch }: {
  doc: LegalDoc;
  onClose: () => void;
  onSwitch: (d: LegalDoc) => void;
}) {
  return (
    <div className="legal-backdrop" role="dialog" aria-modal="true" aria-label={doc === "privacy" ? "Privacy Policy" : "Terms of Use"}>
      <div className="legal-panel">
        <div className="panel-head">
          <h3>{doc === "privacy" ? "Privacy Policy" : "Terms of Use"}</h3>
          <button className="panel-close" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <p className="legal-updated">ChartedLife Charts · Last updated 17 December 2026</p>
        {doc === "privacy" ? <Privacy /> : <Terms />}
        <div className="legal-actions">
          <button className="option" onClick={() => onSwitch(doc === "privacy" ? "terms" : "privacy")}>
            {doc === "privacy" ? "Read Terms of Use" : "Read Privacy Policy"}
          </button>
          <button className="option selected" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}

function Privacy() {
  return (
    <div className="legal-body">
      <h4>Guest use</h4>
      <p>You can use ChartedLife Charts without an account. As a guest, your watchlist, drawings, alerts and settings are stored only in your browser on this device (local storage). We do not receive them.</p>
      <h4>Account and sync</h4>
      <p>If you sign in with Google or an email magic link, authentication is handled by Supabase. We store your account email and one synced data record containing your watchlist, drawings, alerts and settings, so they follow you across devices. Row-level security means only your account can read or write your record.</p>
      <h4>Market data</h4>
      <p>Charts use public Binance market data, requested directly from your browser. Binance may see your IP address as part of serving that data. GOLD is the Binance XAUUSDT perpetual contract — it tracks gold closely but is not spot XAUUSD.</p>
      <p>Pulse shows daily FX reference rates (USD/KWD and our USD Basket proxy, not DXY) from Frankfurter, requested directly from your browser; Frankfurter may see your IP address. No account or personal data is sent. These are daily reference rates, not live quotes.</p>
      <h4>What we do not do</h4>
      <p>We do not sell your data, show ads, place trades, or connect to your broker or exchange account. CLATS analysis runs in your browser and describes the chart; it does not tell you to buy or sell.</p>
      <h4>Your data, your control</h4>
      <p>In your profile you can export your data as JSON at any time, and delete your synced cloud data, which removes your synced record and signs you out. To delete your account itself, email us and we will remove it. Guest data is deleted by clearing your browser site data.</p>
      <h4>Contact</h4>
      <p>Questions or deletion requests: <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </div>
  );
}

function Terms() {
  return (
    <div className="legal-body">
      <h4>What this is</h4>
      <p>ChartedLife Charts is a charting and research tool. It is not financial advice, not a broker, and places no orders. Nothing here is a recommendation to buy or sell any asset.</p>
      <h4>Data honesty</h4>
      <p>Market data comes from public Binance feeds and may be delayed, interrupted or wrong. GOLD is the Binance XAUUSDT perpetual, not spot XAUUSD, and trades 24/7. Symbols labelled not verified may not be real markets. Always verify prices with your own broker before acting.</p>
      <h4>CLATS</h4>
      <p>CLATS marks zones and support/resistance and explains its reasoning. It never forces a buy or sell decision — the decision is always yours. Past marks do not predict future prices.</p>
      <h4>Your account</h4>
      <p>You are responsible for your sign-in. You can export your data and delete your synced cloud data from your profile at any time. We may suspend accounts that abuse the service.</p>
      <h4>No warranty</h4>
      <p>The service is provided as-is, free during beta, with no guarantee of availability or accuracy. To the extent permitted by law, we are not liable for trading losses or decisions made using this tool.</p>
      <h4>Contact</h4>
      <p><a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </div>
  );
}

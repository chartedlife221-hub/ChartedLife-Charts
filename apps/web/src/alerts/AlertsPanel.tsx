import { useEffect, useState } from "react";
import type { AlertCondition, PriceAlert } from "@chartedlife/chart-engine";
import { symbolInfo } from "../feed/binance.js";
import { Icon } from "../ui/icons.js";

export function formatAlertPrice(price: number): string {
  return price.toLocaleString(undefined, {
    maximumFractionDigits: price < 1 ? 6 : price < 100 ? 4 : 2,
  });
}

const CONDITION_LABEL: Record<AlertCondition, string> = {
  above: "crosses above",
  below: "crosses below",
  touch: "touches",
};

export interface HLineOption {
  id: string;
  price: number;
  text?: string | undefined;
}

interface Props {
  alerts: PriceAlert[];
  symbol: string;
  symbolLabel: string;
  /** Live price for the current symbol, null when feed not connected. */
  currentPrice: number | null;
  /** Bar Replay active: evaluation paused, live price hidden. */
  replayPaused?: boolean;
  hlines: HLineOption[];
  notifPermission: NotificationPermission | "unsupported";
  onCreate: (condition: "above" | "below", price: number, note: string) => void;
  onCreateFromLine: (price: number) => void;
  onDelete: (id: string) => void;
  onTogglePause: (id: string) => void;
  onRearm: (id: string) => void;
  onRequestNotifications: () => void;
  onClose: () => void;
}

export function AlertsPanel(props: Props) {
  const {
    alerts, symbol, symbolLabel, currentPrice, replayPaused, hlines, notifPermission,
    onCreate, onCreateFromLine, onDelete, onTogglePause, onRearm,
    onRequestNotifications, onClose,
  } = props;
  const [condition, setCondition] = useState<"above" | "below">("above");
  const [priceText, setPriceText] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Prefill with the live price each time the panel opens on a symbol.
  useEffect(() => {
    setPriceText(currentPrice !== null ? String(currentPrice) : "");
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol]);

  const parsed = Number(priceText.replace(/,/g, ""));
  const priceValid = Number.isFinite(parsed) && parsed > 0;
  const alreadyPast =
    priceValid && currentPrice !== null &&
    ((condition === "above" && currentPrice >= parsed) ||
      (condition === "below" && currentPrice <= parsed));

  const submit = () => {
    if (!priceValid) {
      setFormError("Enter a price above zero.");
      return;
    }
    onCreate(condition, parsed, note.trim());
    setPriceText(""); // clear so a second tap cannot duplicate the alert
    setNote("");
    setFormError(null);
  };

  const order = { active: 0, paused: 1, triggered: 2 } as const;
  const sorted = [...alerts].sort(
    (a, b) => order[a.state] - order[b.state] || b.createdAt - a.createdAt,
  );

  return (
    <>
      <button className="drawer-backdrop" aria-label="Close alerts" onClick={onClose} />
      <aside className="watchlist-drawer alerts-drawer" aria-label="Price alerts">
        <div className="drawer-head">
          <strong>Price alerts</strong>
          <button className="icon-btn drawer-close" aria-label="Close alerts" onClick={onClose}><Icon name="close" /></button>
        </div>
        <p className="alerts-note">
          Free alerts — no 3-alert cap, no expiry. They check live prices and
          fire <strong>while ChartedLife Charts is open in this browser</strong>.
          There is no server push yet, so a closed tab cannot alert you.
        </p>

        <div className="panel-group-label">New alert · {symbolLabel}</div>
        {currentPrice === null ? (
          <p className="alerts-note">{replayPaused
              ? "Bar Replay is on: price alerts are paused and live prices are hidden so replay cannot see future bars. Exit replay to set or resume alerts."
              : `Feed not connected for ${symbolLabel}, so no alert can be set here yet.`}</p>
        ) : (
          <>
            <p className="alerts-note">Last price {formatAlertPrice(currentPrice)}</p>
            <div className="alerts-cond" role="group" aria-label="Alert condition">
              <button
                className={condition === "above" ? "option selected" : "option"}
                aria-pressed={condition === "above"}
                onClick={() => setCondition("above")}
              >
                Crosses above
              </button>
              <button
                className={condition === "below" ? "option selected" : "option"}
                aria-pressed={condition === "below"}
                onClick={() => setCondition("below")}
              >
                Crosses below
              </button>
            </div>
            <label className="alerts-field">
              Price
              <input
                value={priceText}
                inputMode="decimal"
                aria-label="Alert price"
                onChange={(e) => { setPriceText(e.target.value); setFormError(null); }}
              />
            </label>
            <label className="alerts-field">
              Note (optional)
              <input
                value={note}
                maxLength={120}
                placeholder="e.g. gold resistance"
                aria-label="Alert note"
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {alreadyPast && (
              <p className="alerts-note" role="status">
                Price is already {condition === "above" ? "at/above" : "at/below"} this
                level. The alert fires only if price moves back and crosses again.
              </p>
            )}
            {formError && <p className="alerts-error" role="alert">{formError}</p>}
            <button className="option selected alerts-create" onClick={submit}>
              Create free alert
            </button>
          </>
        )}

        {hlines.length > 0 && !replayPaused && (
          <>
            <div className="panel-group-label">Your horizontal lines · {symbolLabel}</div>
            {hlines.map((l) => (
              <div key={l.id} className="alert-row">
                <span className="alert-main">
                  <b>{formatAlertPrice(l.price)}</b>
                  {l.text ? <small>{l.text}</small> : <small>horizontal line</small>}
                </span>
                <button className="mini-btn" onClick={() => onCreateFromLine(l.price)}>
                  Alert on touch
                </button>
              </div>
            ))}
            <p className="alerts-note">
              Uses the line's price now. If you move the line later, delete and
              recreate the alert.
            </p>
          </>
        )}

        {hlines.length > 0 && replayPaused && (
          <p className="alerts-note">
            Alert on touch is paused during Bar Replay — exit replay to
            set alerts from your lines.
          </p>
        )}

        <div className="panel-group-label">
          Your alerts ({alerts.filter((a) => a.state === "active").length} active)
        </div>
        {sorted.length === 0 && (
          <p className="alerts-note">No alerts yet. Set one above — it stays free and does not expire.</p>
        )}
        {sorted.map((a) => (
          <div key={a.id} className={`alert-row alert-${a.state}`}>
            <span className="alert-main">
              <b>{symbolInfo(a.symbol).label}</b>
              <small>
                {CONDITION_LABEL[a.condition]} {formatAlertPrice(a.price)}
                {a.fromDrawing ? " · from line" : ""}
                {a.note ? ` · ${a.note}` : ""}
              </small>
              <small className="alert-state">
                {a.state === "active" && "● Active — checking while open"}
                {a.state === "paused" && "Paused"}
                {a.state === "triggered" && (
                  <>
                    Triggered
                    {a.triggerPrice !== undefined ? ` at ${formatAlertPrice(a.triggerPrice)}` : ""}
                    {a.triggeredAt
                      ? ` · ${new Date(a.triggeredAt).toLocaleString(undefined, {
                          month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
                        })}`
                      : ""}
                  </>
                )}
              </small>
            </span>
            <span className="alert-actions">
              {a.state === "active" && (
                <button className="mini-btn" onClick={() => onTogglePause(a.id)}>Pause</button>
              )}
              {a.state === "paused" && (
                <button className="mini-btn" onClick={() => onTogglePause(a.id)}>Resume</button>
              )}
              {a.state === "triggered" && (
                <button className="mini-btn" onClick={() => onRearm(a.id)}>Re-arm</button>
              )}
              <button
                className="icon-btn"
                aria-label={`Delete alert ${symbolInfo(a.symbol).label} ${CONDITION_LABEL[a.condition]} ${formatAlertPrice(a.price)}`}
                onClick={() => onDelete(a.id)}
              >
                <Icon name="trash" size={18} />
              </button>
            </span>
          </div>
        ))}

        {notifPermission === "default" && (
          <button className="option alerts-notif" onClick={onRequestNotifications}>
            Enable browser notifications (optional)
          </button>
        )}
        {notifPermission === "granted" && (
          <p className="alerts-note">Browser notifications on — they appear while this browser is running.</p>
        )}
        {notifPermission === "denied" && (
          <p className="alerts-note">
            Browser notifications are blocked in site settings. In-app alert
            banners still show while Charts is open.
          </p>
        )}
      </aside>
    </>
  );
}

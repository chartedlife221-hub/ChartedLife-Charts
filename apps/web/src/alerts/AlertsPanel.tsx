import { useEffect, useState } from "react";
import { alertLevel, type AlertCondition, type PriceAlert } from "@chartedlife/chart-engine";
import { symbolInfo } from "../feed/binance.js";
import { Icon } from "../ui/icons.js";
import { makeT, type Language } from "../i18n.js";
import type { ServerAlertUiState } from "./serverAlerts.js";

export function formatAlertPrice(price: number): string {
  return price.toLocaleString(undefined, {
    maximumFractionDigits: price < 1 ? 6 : price < 100 ? 4 : 2,
  });
}

const CONDITION_KEY = {
  above: "condAbove", below: "condBelow", touch: "condTouch",
  cross: "condCross", pct: "condPct", trendline: "condTrendline", rsi: "condRsi",
} as const;

export interface NewAlertInput {
  condition: Exclude<AlertCondition, "touch" | "trendline">;
  price: number;
  note: string;
  pct?: number;
  rsiPeriod?: number;
  rsiThreshold?: number;
  rsiDirection?: "above" | "below";
  repeat?: boolean;
  expiresAt?: number;
}

export interface TrendlineOption {
  id: string;
  text?: string | undefined;
}

export interface HLineOption {
  id: string;
  price: number;
  text?: string | undefined;
}

interface Props {
  lang: Language;
  alerts: PriceAlert[];
  symbol: string;
  symbolLabel: string;
  /** Live price for the current symbol, null when feed not connected. */
  currentPrice: number | null;
  /** Bar Replay active: evaluation paused, live price hidden. */
  replayPaused?: boolean;
  hlines: HLineOption[];
  trendlines?: TrendlineOption[];
  notifPermission: NotificationPermission | "unsupported";
  onCreate: (input: NewAlertInput) => void;
  /** Ticker stream down: checking paused, say so plainly. */
  streamDown?: boolean;
  onCreateFromLine: (price: number) => void;
  onCreateFromTrendline?: (id: string) => void;
  onDelete: (id: string) => void;
  onTogglePause: (id: string) => void;
  onRearm: (id: string) => void;
  onRequestNotifications: () => void;
  onClose: () => void;
  /** v0.31.0 server alerts beta setup (flag-gated, honest labels). */
  serverState: ServerAlertUiState;
  serverError?: string | null;
  onEnableServerAlerts: () => void;
  onDisableServerAlerts: () => void;
}

export function AlertsPanel(props: Props) {
  const t = makeT(props.lang);
  const {
    alerts, symbol, symbolLabel, currentPrice, replayPaused, streamDown, hlines, trendlines,
    notifPermission,
    onCreate, onCreateFromLine, onCreateFromTrendline, onDelete, onTogglePause, onRearm,
    onRequestNotifications, onClose,
  } = props;
  const [condition, setCondition] = useState<NewAlertInput["condition"]>("above");
  const [pctText, setPctText] = useState("");
  const [rsiThresholdText, setRsiThresholdText] = useState("70");
  const [rsiPeriodText, setRsiPeriodText] = useState("14");
  const [rsiDirection, setRsiDirection] = useState<"above" | "below">("above");
  const [repeat, setRepeat] = useState(false);
  const [expiry, setExpiry] = useState("never");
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
  const pct = Number(pctText.replace(/,/g, ""));
  const pctValid = Number.isFinite(pct) && pct !== 0 && pct > -100 && pct <= 1000;
  const rsiThreshold = Number(rsiThresholdText.replace(/,/g, ""));
  const rsiThresholdValid = Number.isFinite(rsiThreshold) && rsiThreshold > 0 && rsiThreshold < 100;
  const rsiPeriod = Math.max(2, Math.min(100, Math.round(Number(rsiPeriodText)) || 14));
  const alreadyPast =
    priceValid && currentPrice !== null &&
    ((condition === "above" && currentPrice >= parsed) ||
      (condition === "below" && currentPrice <= parsed));

  const submit = () => {
    if (condition === "pct") {
      if (!pctValid || currentPrice === null) { setFormError(t("pctInvalid")); return; }
    } else if (condition === "rsi") {
      if (!rsiThresholdValid || currentPrice === null) { setFormError(t("rsiInvalid")); return; }
    } else if (!priceValid) {
      setFormError(t("enterPrice"));
      return;
    }
    const expiryMs = expiry === "1h" ? 3_600_000 : expiry === "1d" ? 86_400_000
      : expiry === "1w" ? 604_800_000 : undefined;
    onCreate({
      condition,
      // pct: price holds the creation reference the % is measured from.
      price: condition === "pct" || condition === "rsi" ? currentPrice! : parsed,
      note: note.trim(),
      ...(condition === "pct" ? { pct } : {}),
      ...(condition === "rsi" ? { rsiPeriod, rsiThreshold, rsiDirection } : {}),
      ...(repeat ? { repeat: true } : {}),
      ...(expiryMs ? { expiresAt: Date.now() + expiryMs } : {}),
    });
    setPriceText(""); // clear so a second tap cannot duplicate the alert
    setPctText("");
    setNote("");
    setFormError(null);
  };

  const order = { active: 0, paused: 1, triggered: 2 } as const;
  const sorted = [...alerts].sort(
    (a, b) => order[a.state] - order[b.state] || b.createdAt - a.createdAt,
  );

  return (
    <>
      <button className="drawer-backdrop" aria-label={t("closeAlerts")} onClick={onClose} />
      <aside className="watchlist-drawer alerts-drawer" aria-label={t("priceAlerts")}>
        <div className="drawer-head">
          <strong>{t("priceAlerts")}</strong>
          <button className="icon-btn drawer-close" aria-label={t("closeAlerts")} onClick={onClose}><Icon name="close" /></button>
        </div>
<p className="alerts-note">{t("alertsIntro")}</p>
        {streamDown && !replayPaused && (
          <p className="alerts-note" role="status">{t("alertsStreamDown")}</p>
        )}

        <div className="panel-group-label">{t("newAlert", { label: symbolLabel })}</div>
        {currentPrice === null ? (
          <p className="alerts-note">{replayPaused ? t("alertsReplayPaused") : t("alertsNoFeed", { label: symbolLabel })}</p>
        ) : (
          <>
            <p className="alerts-note">{t("lastPrice", { price: formatAlertPrice(currentPrice) })}</p>
            <div className="alerts-cond" role="group" aria-label={t("alertCondition")}>
              {([
                ["above", "crossesAbove"], ["below", "crossesBelow"],
                ["cross", "crossesEither"], ["pct", "pctMove"], ["rsi", "rsiCross"],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  className={condition === id ? "option selected" : "option"}
                  aria-pressed={condition === id}
                  onClick={() => setCondition(id)}
                >
                  {t(label)}
                </button>
              ))}
            </div>
            {condition === "rsi" ? (
              <>
                <div className="alerts-cond" role="group" aria-label={t("rsiCross")}>
                  {(["above", "below"] as const).map((dir) => (
                    <button key={dir}
                      className={rsiDirection === dir ? "option selected" : "option"}
                      aria-pressed={rsiDirection === dir}
                      onClick={() => setRsiDirection(dir)}>
                      {t(dir === "above" ? "rsiAbove" : "rsiBelow")}
                    </button>
                  ))}
                </div>
                <label className="alerts-field">
                  {t("rsiThreshold")}
                  <input value={rsiThresholdText} inputMode="decimal" dir="ltr"
                    aria-label={t("rsiThreshold")}
                    onChange={(e) => { setRsiThresholdText(e.target.value); setFormError(null); }} />
                </label>
                <label className="alerts-field">
                  {t("rsiPeriodLabel")}
                  <input value={rsiPeriodText} inputMode="numeric" dir="ltr"
                    aria-label={t("rsiPeriodLabel")}
                    onChange={(e) => setRsiPeriodText(e.target.value)} />
                </label>
                <p className="alerts-note">{t("rsiAlertNote")}</p>
              </>
            ) : condition === "pct" ? (
              <label className="alerts-field">
                {t("pctLabel")}
                <input
                  value={pctText}
                  inputMode="decimal"
                  dir="ltr"
                  aria-label={t("pctLabel")}
                  onChange={(e) => { setPctText(e.target.value); setFormError(null); }}
                />
              </label>
            ) : (
              <label className="alerts-field">
                {t("price")}
                <input
                  value={priceText}
                  inputMode="decimal"
                  dir="ltr"
                  aria-label={t("alertPrice")}
                  onChange={(e) => { setPriceText(e.target.value); setFormError(null); }}
                  onBlur={() => { const v = Number(priceText.replace(/,/g, "")); if (Number.isFinite(v) && v > 0) setPriceText(formatAlertPrice(v)); }}
                />
              </label>
            )}
            <label className="alerts-field">
              {t("noteOptional")}
              <input
                value={note}
                maxLength={120}
                placeholder={t("notePlaceholder")}
                aria-label={t("alertNote")}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {alreadyPast && (
              <p className="alerts-note" role="status">
{condition === "above" ? t("alreadyPastAbove") : t("alreadyPastBelow")}
              </p>
            )}
            {formError && <p className="alerts-error" role="alert">{formError}</p>}
            <div className="alerts-cond">
              <button
                className={repeat ? "option selected" : "option"}
                aria-pressed={repeat}
                onClick={() => setRepeat((r) => !r)}
              >
                {t("repeatAlert")}
              </button>
              <label className="alerts-field alerts-expiry">
                {t("expiryLabel")}
                <select value={expiry} aria-label={t("expiryLabel")}
                  onChange={(e) => setExpiry(e.target.value)}>
                  <option value="never">{t("expiryNever")}</option>
                  <option value="1h">{t("expiry1h")}</option>
                  <option value="1d">{t("expiry1d")}</option>
                  <option value="1w">{t("expiry1w")}</option>
                </select>
              </label>
            </div>
            <button className="option selected alerts-create" onClick={submit}>
              {t("createAlert")}
            </button>
          </>
        )}

        {hlines.length > 0 && !replayPaused && (
          <>
            <div className="panel-group-label">{t("yourHlines", { label: symbolLabel })}</div>
            {hlines.map((l) => (
              <div key={l.id} className="alert-row">
                <span className="alert-main">
                  <b>{formatAlertPrice(l.price)}</b>
                  {l.text ? <small>{l.text}</small> : <small>{t("horizontalLine")}</small>}
                </span>
                <button className="mini-btn" onClick={() => onCreateFromLine(l.price)}>
                  {t("alertOnTouch")}
                </button>
              </div>
            ))}
<p className="alerts-note">{t("linePriceNote")}</p>
          </>
        )}

        {(trendlines?.length ?? 0) > 0 && !replayPaused && onCreateFromTrendline && (
          <>
            <div className="panel-group-label">{t("yourTrendlines", { label: symbolLabel })}</div>
            {trendlines!.map((l) => (
              <div key={l.id} className="alert-row">
                <span className="alert-main">
                  <b>{t("trendlineWord")}</b>
                  {l.text ? <small>{l.text}</small> : null}
                </span>
                <button className="mini-btn" onClick={() => onCreateFromTrendline(l.id)}>
                  {t("alertOnTouch")}
                </button>
              </div>
            ))}
            <p className="alerts-note">{t("trendlineAlertNote")}</p>
          </>
        )}

        {hlines.length > 0 && replayPaused && (
<p className="alerts-note">{t("touchPausedReplay")}</p>
        )}

<div className="panel-group-label">{t("yourAlerts", { n: alerts.filter((a) => a.state === "active").length })}</div>
        {sorted.length === 0 && (
          <p className="alerts-note">{t("noAlerts")}</p>
        )}
        {sorted.map((a) => (
          <div key={a.id} className={`alert-row alert-${a.state}`}>
            <span className="alert-main">
              <b>{symbolInfo(a.symbol).label}</b>
              <small>
                {a.condition === "pct"
                  ? <>{t("condPct", { pct: a.pct ?? 0 })} <bdi dir="ltr">{formatAlertPrice(a.price)}</bdi>
                      {" → "}<bdi dir="ltr">{formatAlertPrice(alertLevel(a))}</bdi></>
                  : a.condition === "rsi"
                    ? <><bdi dir="ltr">RSI({a.rsiPeriod ?? 14})</bdi> {t(a.rsiDirection === "below" ? "condBelow" : "condAbove")}{" "}
                        <bdi dir="ltr">{a.rsiThreshold ?? 70}</bdi></>
                    : <>{t(CONDITION_KEY[a.condition])} <bdi dir="ltr">{formatAlertPrice(a.price)}</bdi></>}
                {a.repeat ? ` · ${t("repeatBadge")}` : ""}
                {a.expired ? ` · ${t("expiredBadge")}` : ""}
                {a.expiresAt && !a.expired ? ` · ${t("expiresAt", { when: new Date(a.expiresAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) })}` : ""}
                {a.fromDrawing ? ` · ${t("fromLine")}` : ""}
                {a.note ? ` · ${a.note}` : ""}
              </small>
              <small className="alert-state">
                {a.state === "active" && t(streamDown ? "activePausedStream" : "activeChecking")}
                {a.state === "paused" && t("paused")}
                {a.state === "triggered" && (
                  <>
                    {t("triggered")}
                    {a.triggerPrice !== undefined ? ` ${t("triggeredAt", { price: formatAlertPrice(a.triggerPrice) })}` : ""}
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
                <button className="mini-btn" onClick={() => onTogglePause(a.id)}>{t("pause")}</button>
              )}
              {a.state === "paused" && (
                <button className="mini-btn" onClick={() => onTogglePause(a.id)}>{t("resume")}</button>
              )}
              {a.state === "triggered" && (
                <button className="mini-btn" onClick={() => onRearm(a.id)}>{t("rearm")}</button>
              )}
              <button
                className="icon-btn"
                aria-label={t("deleteAlertAria", { label: symbolInfo(a.symbol).label, condition: t(CONDITION_KEY[a.condition]), price: formatAlertPrice(a.price) })}
                onClick={() => onDelete(a.id)}
              >
                <Icon name="trash" size={18} />
              </button>
            </span>
          </div>
        ))}

        {notifPermission === "default" && (
          <button className="option alerts-notif" onClick={onRequestNotifications}>
            {t("enableNotif")}
          </button>
        )}
        {notifPermission === "granted" && (
          <p className="alerts-note">{t("notifGranted")}</p>
        )}
        {notifPermission === "denied" && (
<p className="alerts-note">{t("notifDenied")}</p>
        )}

        <div className="panel-group-label">{t("serverAlertsTitle")}</div>
        {props.serverState === "coming-soon" && (
          <p className="alerts-note">{t("serverAlertsComingSoon")}</p>
        )}
        {props.serverState === "sign-in-required" && (
          <p className="alerts-note">{t("serverAlertsSignIn")}</p>
        )}
        {props.serverState === "ios-install-first" && (
          <p className="alerts-note">{t("serverAlertsIos")}</p>
        )}
        {props.serverState === "unsupported" && (
          <p className="alerts-note">{t("serverAlertsUnsupported")}</p>
        )}
        {props.serverState === "denied" && (
          <p className="alerts-note">{t("serverAlertsDenied")}</p>
        )}
        {props.serverState === "ready-to-enable" && (
          <>
            <p className="alerts-note">{t("serverAlertsBody")}</p>
            <button className="option alerts-notif" onClick={props.onEnableServerAlerts}>
              {t("serverAlertsEnable")}
            </button>
          </>
        )}
        {props.serverState === "enabled" && (
          <>
            <p className="alerts-note">{t("serverAlertsEnabled")}</p>
            <button className="option alerts-notif" onClick={props.onDisableServerAlerts}>
              {t("serverAlertsDisable")}
            </button>
          </>
        )}
        {props.serverError && (
          <p className="alerts-error" role="alert">{t("serverAlertsError", { error: props.serverError })}</p>
        )}
      </aside>
    </>
  );
}

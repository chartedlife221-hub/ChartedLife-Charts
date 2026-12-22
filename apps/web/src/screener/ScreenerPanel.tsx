// Screener-lite panel (R2-B v0.33.0). Self-contained and props-driven:
// the caller owns data fetching (catalog + ticker snapshot rows) and
// navigation (onOpen); this panel owns only filter/sort state and runs
// the pure screenRows() logic from chart-engine. No App/i18n/styles
// wiring yet — strings live here (EN/AR by `lang`, overridable via
// `labels` for later i18n migration) and every class is `screener-*`
// for the integration pass to style.
//
// Honesty: the disclaimer is always rendered. This screens only the
// rows handed in, client-side, from a snapshot that may be cached or
// delayed — it is not a live whole-market screener, and unknown
// values render as "—", never as invented numbers.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  formatPriceWithTick, languageDir, languageLocale, screenRows,
  type Language, type ScreenerInputRow, type ScreenerNoteKey,
  type ScreenerQuery, type ScreenerSortDir, type ScreenerSortField,
} from "@chartedlife/chart-engine";

export interface ScreenerPanelLabels {
  title: string;
  disclaimer: string;
  search: string;
  searchPlaceholder: string;
  minRsi: string;
  maxRsi: string;
  minChange: string;
  minVolume: string;
  anyVolume: string;
  sortBy: string;
  sortAsc: string;
  sortDesc: string;
  limit: string;
  reset: string;
  symbol: string;
  price: string;
  change: string;
  volume: string;
  rsi: string;
  sortChange: string;
  sortVolume: string;
  sortRsi: string;
  sortPrice: string;
  loading: string;
  updating: string;
  error: string;
  retry: string;
  emptyNoData: string;
  emptyNoMatches: string;
  /** "{returned} of {matched} shown · {valid} screened" */
  counts: string;
  truncated: string;
  snapshotAt: string;
  rsiComputed: string;
  notes: Record<ScreenerNoteKey, string>;
}

export const SCREENER_LABELS_EN: ScreenerPanelLabels = {
  title: "Screener",
  disclaimer:
    "Client-side snapshot of the loaded catalog — not a live whole-market screener. Values may be cached or delayed, and markets outside the catalog are not shown.",
  search: "Search",
  searchPlaceholder: "Symbol or name",
  minRsi: "RSI min",
  maxRsi: "RSI max",
  minChange: "Change % min",
  minVolume: "Volume min",
  anyVolume: "Any",
  sortBy: "Sort by",
  sortAsc: "Ascending",
  sortDesc: "Descending",
  limit: "Show",
  reset: "Reset filters",
  symbol: "Symbol",
  price: "Price",
  change: "24h %",
  volume: "Volume",
  rsi: "RSI 14",
  sortChange: "Change %",
  sortVolume: "Volume",
  sortRsi: "RSI",
  sortPrice: "Price",
  loading: "Loading snapshot…",
  updating: "Updating…",
  error: "Could not load the screener snapshot.",
  retry: "Retry",
  emptyNoData: "No snapshot rows loaded yet.",
  emptyNoMatches: "No symbols match these filters.",
  counts: "{returned} of {matched} shown · {valid} screened",
  truncated: "More matches exist — raise “Show” or tighten filters.",
  snapshotAt: "Snapshot",
  rsiComputed: "RSI computed from recent closes",
  notes: {
    "screener.note.clientSnapshot": "Filtered on this device from a snapshot.",
    "screener.note.catalogLimited": "Only catalog markets are included.",
    "screener.note.delayedSnapshot": "Snapshot may be cached or delayed.",
    "screener.note.rsiMissing": "Some symbols have no RSI (not enough closes).",
  },
};

export const SCREENER_LABELS_AR: ScreenerPanelLabels = {
  title: "فرز الأسواق",
  disclaimer:
    "لقطة من جانب العميل للكتالوج المحمّل — وليست ماسحًا حيًا للسوق بأكمله. قد تكون القيم مخزنة مؤقتًا أو مؤجلة، والأسواق خارج الكتالوج لا تظهر.",
  search: "بحث",
  searchPlaceholder: "الرمز أو الاسم",
  minRsi: "أدنى RSI",
  maxRsi: "أعلى RSI",
  minChange: "أدنى تغير ٪",
  minVolume: "أدنى حجم",
  anyVolume: "الكل",
  sortBy: "الترتيب حسب",
  sortAsc: "تصاعدي",
  sortDesc: "تنازلي",
  limit: "العرض",
  reset: "إعادة تعيين المرشحات",
  symbol: "الرمز",
  price: "السعر",
  change: "٢٤ ساعة ٪",
  volume: "الحجم",
  rsi: "RSI 14",
  sortChange: "التغير ٪",
  sortVolume: "الحجم",
  sortRsi: "RSI",
  sortPrice: "السعر",
  loading: "جارٍ تحميل اللقطة…",
  updating: "جارٍ التحديث…",
  error: "تعذّر تحميل لقطة الفرز.",
  retry: "إعادة المحاولة",
  emptyNoData: "لا توجد صفوف لقطة محمّلة بعد.",
  emptyNoMatches: "لا توجد رموز تطابق هذه المرشحات.",
  counts: "يظهر {returned} من {matched} · تم فرز {valid}",
  truncated: "توجد نتائج مطابقة أكثر — ارفع «العرض» أو ضيّق المرشحات.",
  snapshotAt: "اللقطة",
  rsiComputed: "RSI محسوب من أسعار الإغلاق الأخيرة",
  notes: {
    "screener.note.clientSnapshot": "تتم التصفية على هذا الجهاز من لقطة.",
    "screener.note.catalogLimited": "تشمل أسواق الكتالوج فقط.",
    "screener.note.delayedSnapshot": "قد تكون اللقطة مخزنة مؤقتًا أو مؤجلة.",
    "screener.note.rsiMissing": "بعض الرموز بلا RSI (إغلاقات غير كافية).",
  },
};

export interface ScreenerPanelProps {
  /** Snapshot rows to screen; fetching/caching is the caller's job. */
  rows: readonly ScreenerInputRow[];
  /** Row tap: open this symbol on the chart. */
  onOpen: (symbol: string) => void;
  lang?: Language;
  /** Partial overrides over the internal EN/AR strings. */
  labels?: Partial<ScreenerPanelLabels>;
  loading?: boolean;
  /** Error message to show; rows (if any) still render below it. */
  error?: string | boolean | null;
  onRetry?: () => void;
  /** Epoch ms the snapshot was taken, shown beside the counts. */
  asOf?: number | null;
  activeSymbol?: string | null;
  initialQuery?: ScreenerQuery;
  onQueryChange?: (query: ScreenerQuery) => void;
}

const VOLUME_PRESETS = [100_000, 1_000_000, 10_000_000, 100_000_000];
const LIMIT_PRESETS = [25, 50, 100, 250];

const numOrUndefined = (text: string): number | undefined => {
  if (!text.trim()) return undefined;
  const n = Number(text);
  return Number.isFinite(n) ? n : undefined;
};
const textOf = (v: number | undefined): string =>
  v === undefined ? "" : String(v);

export function ScreenerPanel(props: ScreenerPanelProps) {
  const lang = props.lang ?? "en";
  const base = lang === "ar" ? SCREENER_LABELS_AR : SCREENER_LABELS_EN;
  const t: ScreenerPanelLabels = {
    ...base,
    ...props.labels,
    notes: { ...base.notes, ...props.labels?.notes },
  };
  const locale = languageLocale(lang);

  const init = props.initialQuery ?? {};
  const [search, setSearch] = useState(init.search ?? "");
  const [minRsi, setMinRsi] = useState(textOf(init.minRsi));
  const [maxRsi, setMaxRsi] = useState(textOf(init.maxRsi));
  const [minChange, setMinChange] = useState(textOf(init.minChangePct));
  const [minVolume, setMinVolume] = useState<number | undefined>(init.minVolumeQuote);
  const [sortBy, setSortBy] = useState<ScreenerSortField>(init.sortBy ?? "change");
  const [sortDir, setSortDir] = useState<ScreenerSortDir>(init.sortDir ?? "desc");
  const [limit, setLimit] = useState<number>(init.limit ?? 50);

  const query: ScreenerQuery = useMemo(() => ({
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(numOrUndefined(minRsi) !== undefined ? { minRsi: numOrUndefined(minRsi) } : {}),
    ...(numOrUndefined(maxRsi) !== undefined ? { maxRsi: numOrUndefined(maxRsi) } : {}),
    ...(numOrUndefined(minChange) !== undefined
      ? { minChangePct: numOrUndefined(minChange) } : {}),
    ...(minVolume !== undefined ? { minVolumeQuote: minVolume } : {}),
    sortBy, sortDir, limit,
  }), [search, minRsi, maxRsi, minChange, minVolume, sortBy, sortDir, limit]);

  const result = useMemo(() => screenRows(props.rows, query), [props.rows, query]);
  const { meta } = result;
  const hasFilters = Boolean(search.trim() || minRsi || maxRsi || minChange
    || minVolume !== undefined);
  const showLoading = Boolean(props.loading) && props.rows.length === 0;

  // Report filter/sort changes (not the initial mount) for callers
  // that persist the query; the panel stays usable uncontrolled.
  const firstQuery = useRef(true);
  useEffect(() => {
    if (firstQuery.current) { firstQuery.current = false; return; }
    props.onQueryChange?.(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const reset = () => {
    setSearch(""); setMinRsi(""); setMaxRsi(""); setMinChange("");
    setMinVolume(undefined); setSortBy("change"); setSortDir("desc"); setLimit(50);
  };

  const fmtVolume = (v: number | null): string => v === null ? "—"
    : v.toLocaleString(locale, { notation: "compact", maximumFractionDigits: 2 });
  const fmtChange = (v: number | null): string => v === null ? "—"
    : `${v > 0 ? "+" : ""}${v.toLocaleString(locale, {
      minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
  const volumeOptions = minVolume !== undefined && !VOLUME_PRESETS.includes(minVolume)
    ? [minVolume, ...VOLUME_PRESETS] : VOLUME_PRESETS;
  const limitOptions = LIMIT_PRESETS.includes(limit)
    ? LIMIT_PRESETS : [limit, ...LIMIT_PRESETS];

  return (
    <section className="screener-panel" dir={languageDir(lang)} aria-label={t.title}>
      <header className="screener-header">
        <h2 className="screener-title">{t.title}</h2>
        {props.loading && !showLoading
          ? <span className="screener-updating" role="status">{t.updating}</span> : null}
      </header>
      <p className="screener-disclaimer">{t.disclaimer}</p>

      <div className="screener-controls">
        <label className="screener-field screener-field-search">
          <span className="screener-field-label">{t.search}</span>
          <input
            className="screener-input" type="search" value={search}
            placeholder={t.searchPlaceholder}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label className="screener-field">
          <span className="screener-field-label">{t.minRsi}</span>
          <input
            className="screener-input" type="number" inputMode="decimal"
            min={0} max={100} value={minRsi} placeholder="0"
            onChange={(e) => setMinRsi(e.target.value)}
          />
        </label>
        <label className="screener-field">
          <span className="screener-field-label">{t.maxRsi}</span>
          <input
            className="screener-input" type="number" inputMode="decimal"
            min={0} max={100} value={maxRsi} placeholder="100"
            onChange={(e) => setMaxRsi(e.target.value)}
          />
        </label>
        <label className="screener-field">
          <span className="screener-field-label">{t.minChange}</span>
          <input
            className="screener-input" type="number" inputMode="decimal"
            value={minChange} placeholder="0"
            onChange={(e) => setMinChange(e.target.value)}
          />
        </label>
        <label className="screener-field">
          <span className="screener-field-label">{t.minVolume}</span>
          <select
            className="screener-select"
            value={minVolume === undefined ? "" : String(minVolume)}
            onChange={(e) => setMinVolume(
              e.target.value === "" ? undefined : Number(e.target.value))}
          >
            <option value="">{t.anyVolume}</option>
            {volumeOptions.map((v) => (
              <option key={v} value={v}>{fmtVolume(v)}+</option>
            ))}
          </select>
        </label>
        <label className="screener-field">
          <span className="screener-field-label">{t.sortBy}</span>
          <select
            className="screener-select" value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ScreenerSortField)}
          >
            <option value="change">{t.sortChange}</option>
            <option value="volume">{t.sortVolume}</option>
            <option value="rsi">{t.sortRsi}</option>
            <option value="price">{t.sortPrice}</option>
          </select>
        </label>
        <button
          type="button" className="screener-sort-dir"
          aria-label={`${t.sortBy}: ${sortDir === "desc" ? t.sortDesc : t.sortAsc}`}
          onClick={() => setSortDir(sortDir === "desc" ? "asc" : "desc")}
        >
          {sortDir === "desc" ? "↓" : "↑"} {sortDir === "desc" ? t.sortDesc : t.sortAsc}
        </button>
        <label className="screener-field">
          <span className="screener-field-label">{t.limit}</span>
          <select
            className="screener-select" value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            {limitOptions.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
        {hasFilters ? (
          <button type="button" className="screener-reset" onClick={reset}>
            {t.reset}
          </button>
        ) : null}
      </div>

      {props.error ? (
        <div className="screener-error" role="alert">
          <span>{typeof props.error === "string" && props.error ? props.error : t.error}</span>
          {props.onRetry ? (
            <button type="button" className="screener-retry" onClick={props.onRetry}>
              {t.retry}
            </button>
          ) : null}
        </div>
      ) : null}

      {showLoading ? (
        <p className="screener-loading" role="status">{t.loading}</p>
      ) : result.rows.length === 0 ? (
        <div className="screener-empty">
          <p>{meta.validCount === 0 ? t.emptyNoData : t.emptyNoMatches}</p>
          {hasFilters ? (
            <button type="button" className="screener-reset" onClick={reset}>
              {t.reset}
            </button>
          ) : null}
        </div>
      ) : (
        <table className="screener-table">
          <thead>
            <tr>
              <th scope="col">{t.symbol}</th>
              <th scope="col">{t.price}</th>
              <th scope="col">{t.change}</th>
              <th scope="col">{t.volume}</th>
              <th scope="col">{t.rsi}</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => {
              const active = props.activeSymbol != null
                && row.symbol === props.activeSymbol.toUpperCase();
              return (
                <tr
                  key={row.symbol}
                  className={active ? "screener-row screener-row-active" : "screener-row"}
                  aria-current={active || undefined}
                  onClick={() => props.onOpen(row.symbol)}
                >
                  <td className="screener-cell-symbol">
                    <button
                      type="button" className="screener-open"
                      onClick={(e) => { e.stopPropagation(); props.onOpen(row.symbol); }}
                    >
                      <span className="screener-symbol" dir="ltr">{row.symbol}</span>
                      {row.label !== row.symbol
                        ? <span className="screener-label">{row.label}</span> : null}
                    </button>
                  </td>
                  <td className="screener-cell-price" dir="ltr">
                    {row.price === null ? "—" : formatPriceWithTick(row.price, undefined, locale)}
                  </td>
                  <td
                    dir="ltr"
                    className={row.changePct === null ? "screener-cell-change"
                      : row.changePct > 0 ? "screener-cell-change screener-up"
                        : row.changePct < 0 ? "screener-cell-change screener-down"
                          : "screener-cell-change"}
                  >
                    {fmtChange(row.changePct)}
                  </td>
                  <td className="screener-cell-volume" dir="ltr">{fmtVolume(row.volumeQuote)}</td>
                  <td
                    className="screener-cell-rsi" dir="ltr"
                    title={row.rsiSource === "computed" ? t.rsiComputed : undefined}
                  >
                    {row.rsi === null ? "—" : row.rsi.toFixed(1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <footer className="screener-footer">
        <span className="screener-counts">
          {t.counts
            .replace("{returned}", String(meta.returnedCount))
            .replace("{matched}", String(meta.matchedCount))
            .replace("{valid}", String(meta.validCount))}
        </span>
        {props.asOf ? (
          <span className="screener-asof">
            {t.snapshotAt}{" "}
            {new Date(props.asOf).toLocaleTimeString(locale, {
              hour: "2-digit", minute: "2-digit",
            })}
          </span>
        ) : null}
        {meta.truncated ? <span className="screener-truncated">{t.truncated}</span> : null}
        <ul className="screener-notes">
          {meta.noteKeys.map((key) => <li key={key}>{t.notes[key]}</li>)}
        </ul>
      </footer>
    </section>
  );
}

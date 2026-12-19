import { useEffect, useState } from "react";
import {
  DEFAULT_FIB_SETTINGS, clampTextSize, cloneFibSettings, drawingStyle, hexToRgba,
  hlineExtentOf, type Drawing, type DrawingStyle, type HlineExtent, type LabelPos, type LineStyle, type TextFont,
} from "@chartedlife/chart-engine";
import { Icon } from "../ui/icons.js";
import { makeT, type Language, type StringKey } from "../i18n.js";

export interface SelectedBounds {
  x: number; y: number; w: number; h: number;
  wrapW: number; wrapH: number;
}

interface Props {
  lang: Language;
  drawing: Drawing;
  /** Kept for caller compatibility; the sheet is docked, not anchored. */
  bounds?: SelectedBounds;
  colors: string[];
  /** While dragging the drawing/handle the sheet dims and ignores touches. */
  dragging?: boolean;
  onPatch: (patch: Partial<Drawing>) => void;
  onClone: () => void;
  onDelete: () => void;
  /** Create a price alert at this drawing level/zone edge. */
  onAlertHere?: (() => void) | undefined;
  /** Button label incl. snapshot price, e.g. "Alert me here · 4,321.5". */
  alertHereLabel?: string | undefined;
  /** Disclosure note (static snapshot / which edge) shown under the row. */
  alertHereNote?: string | undefined;
}

const WIDTHS: DrawingStyle["width"][] = [1, 2, 3];
const LINE_STYLES: { id: LineStyle; label: StringKey; short: StringKey; glyph: string }[] = [
  { id: "solid", label: "solidLine", short: "solid", glyph: "—" },
  { id: "dashed", label: "dashedLine", short: "dashed", glyph: "╌" },
  { id: "dotted", label: "dottedLine", short: "dotted", glyph: "┄" },
];
const EXTENDABLE = new Set(["trendline", "rectangle", "channel", "fib"]);
const FILLABLE = new Set(["rectangle", "ellipse", "triangle", "channel"]);
const LABEL_POSITIONS: { id: LabelPos; label: StringKey }[] = [
  { id: "left", label: "posLeft" },
  { id: "center", label: "posCenter" },
  { id: "right", label: "posRight" },
];
const HLINE_EXTENTS: { id: HlineExtent; label: StringKey }[] = [
  { id: "both", label: "extentBoth" },
  { id: "left", label: "extentLeft" },
  { id: "right", label: "extentRightFull" },
  { id: "segment", label: "extentSegment" },
];
const TEXT_FONTS: { id: TextFont; label: StringKey }[] = [
  { id: "sans", label: "fontSans" },
  { id: "serif", label: "fontSerif" },
  { id: "mono", label: "fontMono" },
];

/**
 * Text/label style controls: size slider (live), font, bold, position.
 * Shared by the docked sheet (with label input) and the defaults panel
 * (style only, applies to the next drawing).
 */
export function TextSettings(props: {
  lang: Language;
  /** Drawing kind: hline labels default right (with the tool). */
  kind?: string;
  style: DrawingStyle;
  /** Label text value; omit in defaults panel. */
  text?: string;
  onText?: (text: string) => void;
  /** Save tapped: parent collapses the sheet so the chart is visible. */
  onSave?: () => void;
  onPatch: (patch: Partial<DrawingStyle>) => void;
}) {
  const t = makeT(props.lang);
  const st = props.style;
  const size = clampTextSize(st.textSize ?? 14);
  const [draft, setDraft] = useState(props.text ?? "");
  useEffect(() => { setDraft(props.text ?? ""); }, [props.text]);
  return (
    <div className="text-settings">
      {props.onText && (
        <form
          className="dt-expand dt-text"
          onSubmit={(e) => { e.preventDefault(); props.onText?.(draft.trim().slice(0, 500)); props.onSave?.(); }}
        >
          <input
            value={draft} maxLength={500} placeholder={t("addLabel")}
            aria-label={t("labelText")}
            onChange={(e) => { setDraft(e.target.value); props.onText?.(e.target.value.slice(0, 500)); }}
          />
          <button className="dt-chip on" type="submit">{t("save")}</button>
        </form>
      )}
      <div className="panel-group-label">{t("labelPosition")}</div>
      <div className="dt-expand" role="group" aria-label={t("labelPosition")}>
        {LABEL_POSITIONS.map((pos) => (
          <button key={pos.id}
            className={(st.labelPos ?? (props.kind === "hline" ? "right" : "center")) === pos.id ? "dt-chip on" : "dt-chip"}
            aria-pressed={(st.labelPos ?? (props.kind === "hline" ? "right" : "center")) === pos.id}
            onClick={() => props.onPatch({ labelPos: pos.id })}>
            {t(pos.label)}
          </button>
        ))}
      </div>
      <div className="slider-row">
        <label htmlFor="text-size-slider">{t("textSize")}</label>
        <button type="button" className="dt-step" aria-label={`${t("textSize")} −1px`}
          disabled={size <= 11} onClick={() => props.onPatch({ textSize: clampTextSize(size - 1) })}>−</button>
        <input
          id="text-size-slider" type="range" min={11} max={36} step={1} value={size}
          aria-label={t("textSize")}
          onChange={(e) => props.onPatch({ textSize: clampTextSize(Number(e.target.value)) })}
        />
        <button type="button" className="dt-step" aria-label={`${t("textSize")} +1px`}
          disabled={size >= 36} onClick={() => props.onPatch({ textSize: clampTextSize(size + 1) })}>+</button>
        <output aria-live="polite">{size}px</output>
      </div>
      <div className="panel-group-label">{t("fontStyle")}</div>
      <div className="dt-expand" role="group" aria-label={t("fontStyle")}>
        {TEXT_FONTS.map((f) => (
          <button key={f.id}
            className={(st.textFont ?? "sans") === f.id ? "dt-chip on" : "dt-chip"}
            aria-pressed={(st.textFont ?? "sans") === f.id}
            onClick={() => props.onPatch({ textFont: f.id })}>
            {t(f.label)}
          </button>
        ))}
        <button
          className={st.textBold ? "dt-chip on" : "dt-chip"}
          aria-pressed={!!st.textBold}
          onClick={() => props.onPatch({ textBold: !st.textBold })}>
          <strong>{t("bold")}</strong>
        </button>
      </div>
    </div>
  );
}

/** Fill + Fibonacci + text custom settings, shared by sheet and style panel. */
export function DrawingSettings(props: {
  lang: Language;
  kind: string; style: DrawingStyle; colors: string[];
  onPatch: (patch: Partial<DrawingStyle>) => void;
}) {
  const t = makeT(props.lang);
  const st = props.style;
  const fib = st.fib ?? DEFAULT_FIB_SETTINGS;
  const patchFib = (next: typeof fib) => props.onPatch({ fib: cloneFibSettings(next) });
  const fillPct = Math.round((st.fillOpacity ?? 0.14) * 100);
  const fillColor = st.fillColor ?? st.color;
  return (
    <div className="draw-settings">
      {FILLABLE.has(props.kind) && (<>
        <div className="panel-group-label">{t("bgFill")}</div>
        <div className="dt-expand dt-swatches">
          {props.colors.map((c) => (
            <button key={c} className={`dt-swatch${fillColor === c ? " active" : ""}`}
              style={{ background: c }} aria-label={t("fillColor", { color: c })}
              aria-pressed={fillColor === c}
              onClick={() => props.onPatch({ fillColor: c, ...(st.fillOpacity === 0 ? { fillOpacity: 0.18 } : {}) })} />
          ))}
        </div>
        <div className="slider-row fill-slider-row">
          <label htmlFor="fill-opacity-slider">{t("fillOpacity")}</label>
          <input
            id="fill-opacity-slider" type="range" min={0} max={60} step={1} value={fillPct}
            aria-label={t("fillOpacity")}
            className="fill-slider"
            style={{
              background: `linear-gradient(${props.lang === "ar" ? "to left" : "to right"}, ${hexToRgba(fillColor, 0)}, ${hexToRgba(fillColor, 0.6)})`,
            }}
            onChange={(e) => props.onPatch({ fillOpacity: Number(e.target.value) / 100 })}
          />
          <output aria-live="polite">{fillPct === 0 ? t("noFill") : `${fillPct}%`}</output>
        </div>
      </>)}
      {props.kind === "fib" && (<>
        <div className="panel-group-label">{t("fibLevels")}</div>
        <div className="fib-levels">
          {fib.levels.map((l) => (
            <span key={l.level} className={l.visible ? "fib-level" : "fib-level off"}>
              <button className="fib-dot" style={{ background: l.color }}
                aria-label={t("colourForLevel", { level: (l.level * 100).toFixed(1) })}
                onClick={() => {
                  const idx = props.colors.indexOf(l.color);
                  const color = props.colors[(idx + 1) % props.colors.length]!;
                  patchFib({ ...fib, levels: fib.levels.map((x) => x.level === l.level ? { ...x, color, visible: true } : x) });
                }} />
              <button className="fib-toggle" aria-pressed={l.visible}
                aria-label={t(l.visible ? "hideLevel" : "showLevel", { level: (l.level * 100).toFixed(1) })}
                onClick={() => patchFib({ ...fib, levels: fib.levels.map((x) => x.level === l.level ? { ...x, visible: !x.visible } : x) })}>
                {(l.level * 100).toFixed(1)}%
              </button>
            </span>
          ))}
        </div>
        <div className="dt-expand">
          <button className={fib.showLabels ? "dt-chip on" : "dt-chip"} aria-pressed={fib.showLabels}
            onClick={() => patchFib({ ...fib, showLabels: !fib.showLabels })}>{t("labels")}</button>
          <button className={fib.extend ? "dt-chip on" : "dt-chip"} aria-pressed={fib.extend}
            onClick={() => patchFib({ ...fib, extend: !fib.extend })}>{t("extendRight")}</button>
          <button className="dt-chip" onClick={() => patchFib(cloneFibSettings(DEFAULT_FIB_SETTINGS))}>{t("resetLevels")}</button>
        </div>
      </>)}
      <TextSettings lang={props.lang} kind={props.kind} style={st} onPatch={props.onPatch} />
    </div>
  );
}

/**
 * Bottom-docked style sheet for the selected user drawing. It lives in
 * footer space — never beside the drawing — so adjusting the tool
 * never means fighting the sheet with the same finger. While dragging
 * it dims and ignores touches. CLATS marks never render this.
 */
export function DrawingToolbar(p: Props) {
  const t = makeT(p.lang);
  const [open, setOpen] = useState<"color" | "width" | "line" | "text" | "settings" | "extent" | null>(null);
  useEffect(() => { setOpen(null); }, [p.drawing.id]);
  const st = drawingStyle(p.drawing);
  const toggle = (v: typeof open) => setOpen((o) => (o === v ? null : v));

  return (
    <div
      className={`drawing-toolbar docked${p.dragging ? " dragging" : ""}${open ? " expanded" : ""}${open === "text" ? " editing-text" : ""}`}
      role="toolbar"
      aria-label={t("selectedOptions", { kind: p.drawing.kind })}
      data-panel-root
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="dt-row">
        <button className="dt-btn" aria-label={t("color")} title={t("color")} aria-expanded={open === "color"} onClick={() => toggle("color")}>
          <span className="dt-dot" style={{ background: st.color }} /><small>{t("color")}</small>
        </button>
        <button className="dt-btn" aria-label={t("lineWidth")} title={t("lineWidth")} aria-expanded={open === "width"} onClick={() => toggle("width")}>
          <span>{st.width}px</span><small>{t("width")}</small>
        </button>
        <button className="dt-btn" aria-label={t("lineStyle")} title={t("lineStyle")} aria-expanded={open === "line"} onClick={() => toggle("line")}>
          <span>{LINE_STYLES.find((l) => l.id === st.lineStyle)?.glyph}</span><small>{t("drawStyle")}</small>
        </button>
        <button className="dt-btn" aria-label={t("labelText")} title={t("labelText")} aria-expanded={open === "text"} onClick={() => toggle("text")}>
          <Icon name="text" size={18} /><small>{t("labelText")}</small>
        </button>
        {(FILLABLE.has(p.drawing.kind) || p.drawing.kind === "fib") && (
          <button className="dt-btn" aria-label={p.drawing.kind === "fib" ? t("fibSettings") : t("fillSettings")}
            title={t("settings")} aria-expanded={open === "settings"} onClick={() => toggle("settings")}>
            <Icon name="settings" size={18} /><small>{p.drawing.kind === "fib" ? t("levels") : t("fill")}</small>
          </button>
        )}
        {p.drawing.kind === "hline" && (
          <button className={hlineExtentOf(p.drawing) !== "both" ? "dt-btn on" : "dt-btn"}
            aria-label={t("lineExtent")} title={t("lineExtent")}
            aria-expanded={open === "extent"} onClick={() => toggle("extent")}>
            <Icon name="extend" size={18} /><small>{t("extend")}</small>
          </button>
        )}
        {EXTENDABLE.has(p.drawing.kind) && (
          <button
            className={(p.drawing.kind === "fib" ? st.fib?.extend : p.drawing.extendRight) ? "dt-btn on" : "dt-btn"}
            aria-label={t("extendEdge")}
            aria-pressed={!!(p.drawing.kind === "fib" ? st.fib?.extend : p.drawing.extendRight)}
            title={t("extendRight")}
            onClick={() => p.drawing.kind === "fib"
              ? p.onPatch({ fib: { ...(st.fib ?? DEFAULT_FIB_SETTINGS), extend: !(st.fib?.extend) } })
              : p.onPatch({ extendRight: !p.drawing.extendRight })}
          ><Icon name="extend" size={18} /><small>{t("extend")}</small></button>
        )}
        {p.onAlertHere && (p.drawing.kind === "hline" || p.drawing.kind === "rectangle" || p.drawing.kind === "trendline") && (
          <button className="dt-btn dt-alert" aria-label={p.alertHereLabel ?? t("alertMeHere")} title={p.alertHereNote ?? t("alertMeHereNote")} onClick={p.onAlertHere}>
            <Icon name="bell" size={18} /><small>{p.alertHereLabel ?? t("alertMeHere")}</small>
          </button>
        )}
        <button className="dt-btn" aria-label={t("cloneDrawing")} title={t("clone")} onClick={p.onClone}><Icon name="clone" size={18} /><small>{t("clone")}</small></button>
        <button
          className={p.drawing.locked ? "dt-btn on" : "dt-btn"}
          aria-label={p.drawing.locked ? t("unlockDrawing") : t("lockDrawing")}
          aria-pressed={!!p.drawing.locked}
          title={p.drawing.locked ? t("lockedTapUnlock") : t("lock")}
          onClick={() => p.onPatch({ locked: !p.drawing.locked })}
        ><Icon name={p.drawing.locked ? "lock" : "unlock"} size={18} /><small>{p.drawing.locked ? t("unlock") : t("lock")}</small></button>
        <button className="dt-btn" aria-label={t("hideDrawing")} title={t("hideTitle")} onClick={() => p.onPatch({ hidden: true })}><Icon name="eye" size={18} /><small>{t("hide")}</small></button>
        <button className="dt-btn dt-delete" aria-label={p.drawing.locked ? t("deleteLocked") : t("deleteDrawing")} title={p.drawing.locked ? t("lockedUnlockFirst") : t("delete")} onClick={p.onDelete}><Icon name="trash" size={18} /><small>{t("delete")}</small></button>
        <button
          className="dt-btn dt-expand-btn"
          aria-label={open ? t("collapseStyle") : t("expandStyle")}
          aria-expanded={open !== null}
          onClick={() => setOpen((o) => (o ? null : "settings"))}
        ><span className={open ? "chev open" : "chev"}><Icon name="chevron" size={18} /></span></button>
      </div>
      {p.onAlertHere && (p.drawing.kind === "hline" || p.drawing.kind === "rectangle" || p.drawing.kind === "trendline") && (
        <p className="dt-alert-note">{p.alertHereNote ?? t("alertMeHereNote")}</p>
      )}
      {open === "color" && (
        <div className="dt-expand dt-swatches">
          {p.colors.map((c) => (
            <button
              key={c}
              className={`dt-swatch${st.color === c ? " active" : ""}`}
              style={{ background: c }}
              aria-label={t("color")}
              aria-pressed={st.color === c}
              onClick={() => { p.onPatch({ color: c }); setOpen(null); }}
            />
          ))}
        </div>
      )}
      {open === "width" && (
        <div className="dt-expand">
          {WIDTHS.map((w) => (
            <button key={w} className={st.width === w ? "dt-chip on" : "dt-chip"} aria-pressed={st.width === w} onClick={() => { p.onPatch({ width: w }); setOpen(null); }}>
              {w}px
            </button>
          ))}
        </div>
      )}
      {open === "line" && (
        <div className="dt-expand">
          {LINE_STYLES.map((ls) => (
            <button key={ls.id} className={st.lineStyle === ls.id ? "dt-chip on" : "dt-chip"} aria-pressed={st.lineStyle === ls.id} onClick={() => { p.onPatch({ lineStyle: ls.id }); setOpen(null); }}>
              {ls.glyph} {t(ls.short)}
            </button>
          ))}
        </div>
      )}
      {open === "extent" && p.drawing.kind === "hline" && (<>
        <div className="panel-group-label">{t("lineExtent")}</div>
        <div className="dt-expand" role="group" aria-label={t("lineExtent")}>
          {HLINE_EXTENTS.map((e) => (
            <button key={e.id}
              className={hlineExtentOf(p.drawing) === e.id ? "dt-chip on" : "dt-chip"}
              aria-pressed={hlineExtentOf(p.drawing) === e.id}
              onClick={() => p.onPatch({ hlineExtent: e.id })}>{t(e.label)}</button>
          ))}
        </div>
      </>)}
      {open === "settings" && (
        <DrawingSettings lang={p.lang} kind={p.drawing.kind} style={st} colors={p.colors}
          onPatch={(patch) => p.onPatch(patch)} />
      )}
      {open === "text" && (
        <TextSettings
          lang={p.lang} kind={p.drawing.kind} style={st} text={p.drawing.text ?? ""}
          onText={(text) => p.onPatch({ text })}
          onSave={() => setOpen(null)}
          onPatch={(patch) => p.onPatch(patch)}
        />
      )}
    </div>
  );
}

import { useEffect, useState } from "react";
import { DEFAULT_FIB_SETTINGS, cloneFibSettings, drawingStyle, floatingBarPlacement, type Drawing, type DrawingStyle, type LineStyle } from "@chartedlife/chart-engine";
import { Icon } from "../ui/icons.js";
import { makeT, type Language, type StringKey } from "../i18n.js";

export interface SelectedBounds {
  x: number; y: number; w: number; h: number;
  wrapW: number; wrapH: number;
}

interface Props {
  lang: Language;
  drawing: Drawing;
  bounds: SelectedBounds;
  colors: string[];
  onPatch: (patch: Partial<Drawing>) => void;
  onClone: () => void;
  onDelete: () => void;
}

const WIDTHS: DrawingStyle["width"][] = [1, 2, 3];
const LINE_STYLES: { id: LineStyle; label: StringKey; short: StringKey; glyph: string }[] = [
  { id: "solid", label: "solidLine", short: "solid", glyph: "—" },
  { id: "dashed", label: "dashedLine", short: "dashed", glyph: "╌" },
  { id: "dotted", label: "dottedLine", short: "dotted", glyph: "┄" },
];
const EXTENDABLE = new Set(["trendline", "rectangle", "channel", "fib"]);
const FILLABLE = new Set(["rectangle", "ellipse", "triangle", "channel"]);
const FILL_OPACITIES = [0, 0.1, 0.18, 0.3, 0.45];

/** Fill + Fibonacci custom settings, shared by toolbar and style panel. */
export function DrawingSettings(props: {
  lang: Language;
  kind: string; style: DrawingStyle; colors: string[];
  onPatch: (patch: Partial<DrawingStyle>) => void;
}) {
  const t = makeT(props.lang);
  const st = props.style;
  const fib = st.fib ?? DEFAULT_FIB_SETTINGS;
  const patchFib = (next: typeof fib) => props.onPatch({ fib: cloneFibSettings(next) });
  return (
    <div className="draw-settings">
      {FILLABLE.has(props.kind) && (<>
        <div className="panel-group-label">{t("bgFill")}</div>
        <div className="dt-expand dt-swatches">
          {props.colors.map((c) => (
            <button key={c} className={`dt-swatch${(st.fillColor ?? st.color) === c ? " active" : ""}`}
              style={{ background: c }} aria-label={t("fillColor", { color: c })}
              aria-pressed={(st.fillColor ?? st.color) === c}
              onClick={() => props.onPatch({ fillColor: c, ...(st.fillOpacity === 0 ? { fillOpacity: 0.18 } : {}) })} />
          ))}
        </div>
        <div className="dt-expand" role="group" aria-label={t("fillOpacity")}>
          {FILL_OPACITIES.map((o) => (
            <button key={o} className={(st.fillOpacity ?? 0.14) === o ? "dt-chip on" : "dt-chip"}
              aria-pressed={(st.fillOpacity ?? 0.14) === o}
              onClick={() => props.onPatch({ fillOpacity: o })}>
              {o === 0 ? t("noFill") : `${Math.round(o * 100)}%`}
            </button>
          ))}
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
    </div>
  );
}

/**
 * Floating toolbar anchored near the selected user drawing.
 * Style edits apply to this drawing only, never next-drawing defaults.
 * CLATS marks never render this — they keep their reason card.
 */
export function DrawingToolbar(p: Props) {
  const t = makeT(p.lang);
  const [open, setOpen] = useState<"color" | "width" | "line" | "text" | "settings" | null>(null);
  const [textDraft, setTextDraft] = useState(p.drawing.text ?? "");
  useEffect(() => { setOpen(null); setTextDraft(p.drawing.text ?? ""); }, [p.drawing.id, p.drawing.text]);
  const st = drawingStyle(p.drawing);
  const expanded = open !== null;
  // Buttons wrap (no hidden scroll row): estimate rows from width.
  const barH = 118 + (open === "settings" ? 240 : expanded ? 60 : 0);
  // Never covers the tool rail (Fib/H-Line/Text shortcuts), the price
  // axis LIVE pill, or the pill row — see floatingBarPlacement.
  const { left, top, width: barW } = floatingBarPlacement({
    wrapW: p.bounds.wrapW, wrapH: p.bounds.wrapH,
    centerX: p.bounds.x + p.bounds.w / 2,
    anchorTop: p.bounds.y, anchorBottom: p.bounds.y + p.bounds.h, barH,
  });
  const toggle = (v: typeof open) => setOpen((o) => (o === v ? null : v));

  return (
    <div
      className="drawing-toolbar"
      role="toolbar"
      aria-label={t("selectedOptions", { kind: p.drawing.kind })}
      data-panel-root
      style={{ left, top, width: barW }}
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
        <button className="dt-btn" aria-label={t("cloneDrawing")} title={t("clone")} onClick={p.onClone}><Icon name="clone" size={18} /><small>{t("clone")}</small></button>
        <button
          className={p.drawing.locked ? "dt-btn on" : "dt-btn"}
          aria-label={p.drawing.locked ? t("unlockDrawing") : t("lockDrawing")}
          aria-pressed={!!p.drawing.locked}
          title={p.drawing.locked ? t("lockedTapUnlock") : t("lock")}
          onClick={() => p.onPatch({ locked: !p.drawing.locked })}
        ><Icon name={p.drawing.locked ? "lock" : "unlock"} size={18} /><small>{p.drawing.locked ? t("unlock") : t("lock")}</small></button>
        <button className="dt-btn" aria-label={t("hideDrawing")} title={t("hideTitle")} onClick={() => p.onPatch({ hidden: true })}><Icon name="eye" size={18} /><small>{t("hide")}</small></button>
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
        {p.drawing.kind === "text" && (
          <button className="dt-btn" aria-label={t("editText")} title={t("editText")} aria-expanded={open === "text"} onClick={() => toggle("text")}><Icon name="text" size={18} /><small>{t("edit")}</small></button>
        )}
        {(FILLABLE.has(p.drawing.kind) || p.drawing.kind === "fib") && (
          <button className="dt-btn" aria-label={p.drawing.kind === "fib" ? t("fibSettings") : t("fillSettings")}
            title={t("settings")} aria-expanded={open === "settings"} onClick={() => toggle("settings")}>
            <Icon name="settings" size={18} /><small>{p.drawing.kind === "fib" ? t("levels") : t("fill")}</small>
          </button>
        )}
        <button className="dt-btn dt-delete" aria-label={p.drawing.locked ? t("deleteLocked") : t("deleteDrawing")} title={p.drawing.locked ? t("lockedUnlockFirst") : t("delete")} onClick={p.onDelete}><Icon name="trash" size={18} /><small>{t("delete")}</small></button>
      </div>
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
      {open === "settings" && (
        <DrawingSettings lang={p.lang} kind={p.drawing.kind} style={st} colors={p.colors}
          onPatch={(patch) => p.onPatch(patch)} />
      )}
      {open === "text" && (
        <form
          className="dt-expand dt-text"
          onSubmit={(e) => {
            e.preventDefault();
            const t = textDraft.trim().slice(0, 500);
            if (t) { p.onPatch({ text: t }); setOpen(null); }
          }}
        >
          <input value={textDraft} maxLength={500} aria-label={t("drawingText")} onChange={(e) => setTextDraft(e.target.value)} />
          <button className="dt-chip on" type="submit">{t("save")}</button>
        </form>
      )}
    </div>
  );
}

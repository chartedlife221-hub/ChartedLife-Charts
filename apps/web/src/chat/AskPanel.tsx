import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/icons.js";
import { makeT, type Language, type StringKey } from "../i18n.js";

export interface ChatMessage {
  id: number;
  from: "you" | "clats";
  lines: string[];
}

// Quick chips show translated labels but send the English command
// askData parses, so Arabic UI never breaks the rule engine.
const QUICK: { label: StringKey; send: string }[] = [
  { label: "quickFull", send: "Full analysis" },
  { label: "quickSR", send: "4H support and resistance" },
  { label: "quickTrend", send: "Trendlines" },
  { label: "quickChannel", send: "Draw a channel" },
  { label: "quickOB", send: "Order blocks" },
];

interface Props {
  lang: Language;
  messages: ChatMessage[];
  busy: boolean;
  marksShown: number;
  meta?: string | null;
  onAsk: (text: string) => void;
  onClear: () => void;
  onClose: () => void;
  /** Collapsed after an answer so the drawn marks stay visible. */
  minimized?: boolean;
  onExpand?: () => void;
  onCollapse?: () => void;
}

/** Ask CLATS: a trading-only chat that reads and draws on the chart. */
export function AskPanel(p: Props) {
  const t = makeT(p.lang);
  const [text, setText] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const wasMinimized = useRef(p.minimized);
  useEffect(() => {
    const list = listRef.current;
    if (!list || p.minimized) { wasMinimized.current = p.minimized; return; }
    const lastMsg = p.messages[p.messages.length - 1];
    if (lastMsg?.from === "clats" || wasMinimized.current) {
      // Answer opens at its TOP (scrollTop of the answer start),
      // never scrolled to the end of a long answer.
      const answers = list.querySelectorAll(".ask-clats");
      const lastAnswer = answers[answers.length - 1] as HTMLElement | undefined;
      list.scrollTop = lastAnswer ? Math.max(0, lastAnswer.offsetTop - 8) : 0;
    } else {
      list.scrollTop = list.scrollHeight;
    }
    wasMinimized.current = p.minimized;
  }, [p.messages, p.busy, p.minimized]);

  const send = (value: string) => {
    const v = value.trim();
    if (!v || p.busy) return;
    p.onAsk(v);
    setText("");
  };

  if (p.minimized) {
    const last = [...p.messages].reverse().find((m) => m.from === "clats");
    return (
      <section className="ask-panel ask-min" aria-label={t("askAnswer")}>
        <header className="ask-head">
          <strong>{t("askClats")}</strong>
          <span className="ask-sub">{p.meta ? t("marksMeta", { meta: p.meta }) : t("ruleBased")}</span>
          <button className="mini-btn" onClick={p.onExpand}>{t("expand")}</button>
          <button className="icon-btn" aria-label={t("closeAsk")} onClick={p.onClose}><Icon name="close" size={18} /></button>
        </header>
        {last && <p className="ask-min-line">{last.lines.slice(0, 2).join(" ")}</p>}
      </section>
    );
  }
  return (
    <section className="ask-panel" aria-label={t("askClats")}>
      <header className="ask-head">
        <strong>{t("askClats")}</strong>
        <span className="ask-sub">{t("ruleBased")}{p.meta ? ` · ${t("marksMeta", { meta: p.meta })}` : ""}</span>
        {p.marksShown > 0 && (
          <button className="mini-btn ask-clear" onClick={p.onClear}>{t("clearMarks", { n: p.marksShown })}</button>
        )}
        {p.onCollapse && <button className="mini-btn" onClick={p.onCollapse}>{t("collapse")}</button>}
        <button className="icon-btn" aria-label={t("closeAsk")} onClick={p.onClose}><Icon name="close" size={18} /></button>
      </header>
      <div className="ask-list" ref={listRef} role="log" aria-live="polite">
        {p.messages.length === 0 && (
<p className="ask-empty">{t("askEmpty")}</p>
        )}
        {p.messages.map((m) => (
          <div key={m.id} className={`ask-msg ask-${m.from}`}>
            {m.lines.map((l, i) => <p key={i}>{l}</p>)}
          </div>
        ))}
        {p.busy && <div className="ask-msg ask-clats"><p>{t("readingChart")}</p></div>}
      </div>
      <div className="ask-quick">
        {QUICK.map((q) => (
          <button key={q.send} className="chip" disabled={p.busy} onClick={() => send(q.send)}>{t(q.label)}</button>
        ))}
      </div>
      <form
        className="ask-form"
        onSubmit={(e) => { e.preventDefault(); send(text); }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("askPlaceholder")}
          aria-label={t("askClats")}
          maxLength={200}
        />
        <button className="option" type="submit" disabled={p.busy || !text.trim()}>{t("ask")}</button>
      </form>
    </section>
  );
}

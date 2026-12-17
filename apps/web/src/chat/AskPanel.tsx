import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/icons.js";

export interface ChatMessage {
  id: number;
  from: "you" | "clats";
  lines: string[];
}

const QUICK = ["Full analysis", "4H support and resistance", "Trendlines", "Draw a channel", "Order blocks"];

interface Props {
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
      <section className="ask-panel ask-min" aria-label="Ask CLATS answer">
        <header className="ask-head">
          <strong>Ask CLATS</strong>
          <span className="ask-sub">{p.meta ? `Marks: ${p.meta}` : "Rule-based · not AI"}</span>
          <button className="mini-btn" onClick={p.onExpand}>Expand</button>
          <button className="icon-btn" aria-label="Close Ask CLATS" onClick={p.onClose}><Icon name="close" size={18} /></button>
        </header>
        {last && <p className="ask-min-line">{last.lines.slice(0, 2).join(" ")}</p>}
      </section>
    );
  }
  return (
    <section className="ask-panel" aria-label="Ask CLATS">
      <header className="ask-head">
        <strong>Ask CLATS</strong>
        <span className="ask-sub">Rule-based · not AI{p.meta ? ` · Marks: ${p.meta}` : ""}</span>
        {p.marksShown > 0 && (
          <button className="mini-btn ask-clear" onClick={p.onClear}>Clear {p.marksShown} marks</button>
        )}
        {p.onCollapse && <button className="mini-btn" onClick={p.onCollapse}>Collapse</button>}
        <button className="icon-btn" aria-label="Close Ask CLATS" onClick={p.onClose}><Icon name="close" size={18} /></button>
      </header>
      <div className="ask-list" ref={listRef} role="log" aria-live="polite">
        {p.messages.length === 0 && (
          <p className="ask-empty">
            Ask me to read or draw on this chart, for example "4H support and resistance",
            "trendlines on 1D" or "full analysis".
          </p>
        )}
        {p.messages.map((m) => (
          <div key={m.id} className={`ask-msg ask-${m.from}`}>
            {m.lines.map((l, i) => <p key={i}>{l}</p>)}
          </div>
        ))}
        {p.busy && <div className="ask-msg ask-clats"><p>Reading the chart…</p></div>}
      </div>
      <div className="ask-quick">
        {QUICK.map((q) => (
          <button key={q} className="chip" disabled={p.busy} onClick={() => send(q)}>{q}</button>
        ))}
      </div>
      <form
        className="ask-form"
        onSubmit={(e) => { e.preventDefault(); send(text); }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask: 4H support…"
          aria-label="Ask CLATS"
          maxLength={200}
        />
        <button className="option" type="submit" disabled={p.busy || !text.trim()}>Ask</button>
      </form>
    </section>
  );
}

import { Component, type ErrorInfo, type ReactNode } from "react";

/**
 * Last-resort boundary: a render-time throw must never white-screen a
 * beta user with no way out. Deliberately independent of App state and
 * the i18n module — it reads only the persisted language flag and raw
 * localStorage, so it works even if the failure is in App itself.
 */
const STRINGS = {
  en: {
    title: "Something went wrong",
    body: "ChartedLife Charts hit an unexpected error. Your drawings and watchlist on this device are still saved. Reload to continue, or export a copy of your data first.",
    reload: "Reload",
    exportData: "Export my data",
  },
  ar: {
    title: "حدث خطأ ما",
    body: "واجه ChartedLife Charts خطأً غير متوقع. رسوماتك وقائمة المراقبة على هذا الجهاز ما زالت محفوظة. أعد التحميل للمتابعة، أو صدّر نسخة من بياناتك أولاً.",
    reload: "إعادة التحميل",
    exportData: "تصدير بياناتي",
  },
} as const;

function boundaryLang(): "en" | "ar" {
  try {
    return JSON.parse(localStorage.getItem("chartedlife.language") ?? '"en"') === "ar"
      ? "ar"
      : "en";
  } catch {
    return "en";
  }
}

function exportLocalData(): void {
  const data: Record<string, unknown> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith("chartedlife.")) continue;
      const raw = localStorage.getItem(k);
      if (raw === null) continue;
      try { data[k] = JSON.parse(raw) as unknown; } catch { data[k] = raw; }
    }
  } catch { /* storage unavailable; export what we have (possibly empty) */ }
  const payload = {
    app: "ChartedLife Charts",
    exportedAt: new Date().toISOString(),
    source: "error-boundary local export",
    local: data,
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "chartedlife-my-data.json";
  a.click();
  URL.revokeObjectURL(url);
}

interface State { failed: boolean }

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // No telemetry backend ($0, privacy): console only, so a user who
    // reports the failure can be asked for this line.
    console.error("ChartedLife Charts render error:", error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const lang = boundaryLang();
    const s = STRINGS[lang];
    const button = {
      padding: "10px 18px",
      borderRadius: 999,
      border: "1px solid #c9a227",
      fontSize: 15,
      cursor: "pointer",
    } as const;
    return (
      <div
        dir={lang === "ar" ? "rtl" : "ltr"}
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: 24,
          textAlign: "center",
          background: "#0b1220",
          color: "#e8e4d8",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 22, color: "#c9a227" }}>{s.title}</h1>
        <p style={{ margin: 0, maxWidth: 420, lineHeight: 1.5 }}>{s.body}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button
            type="button"
            style={{ ...button, background: "#c9a227", color: "#0b1220", fontWeight: 600 }}
            onClick={() => window.location.reload()}
          >
            {s.reload}
          </button>
          <button
            type="button"
            style={{ ...button, background: "transparent", color: "#e8e4d8" }}
            onClick={exportLocalData}
          >
            {s.exportData}
          </button>
        </div>
      </div>
    );
  }
}

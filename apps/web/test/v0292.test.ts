import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(
  new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(
  new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.29.2 Esc + import stale state wiring", () => {
  it("version v0.29.2 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.10");
    expect(makeT("ar")("appVersion")).toContain("v0.36.10");
    expect(readme).toContain("v0.36.10 beta");
    expect(changelog).toContain("## v0.29.2");
  });

  it("capture-phase Escape closes topmost before tool-cancel", () => {
    expect(app).toContain("onKeyCapture");
    expect(app).toContain(
      'window.addEventListener("keydown", onKeyCapture, true)');
    expect(app).toContain("e.preventDefault(); e.stopPropagation();");
    expect(app).toContain('case "import": closeImport(); return;');
    // No layer + typing: untouched.
    expect(app).toContain('if (typing && layer === "none") return;');
    // Canvas never cancels the tool for Escape typed in a field.
    expect(canvas).toContain('target.tagName === "TEXTAREA"');
  });

  it("import close clears everything; reopen is fresh", () => {
    expect(app).toContain("const closeImport = useCallback");
    expect(app).toContain(
      'setImportOpen(false); setImportText(""); setImportPreview(null);');
    expect(app).toContain("setImportPreviewed(false);");
    expect(app).toContain("onClick={closeImport}");
    // No direct close bypassing the clear path.
    expect(app).not.toContain("onClick={() => setImportOpen(false)}");
  });

  it("nothing-recognisable only after Preview", () => {
    expect(app).toContain("importPreviewed && importText.trim()");
    expect(app).toContain("setImportPreviewed(true);");
    expect(app).not.toContain(
      "{importText.trim() && importPreview === null && (");
  });

  it("close returns to Watch when opened from there", () => {
    expect(app).toContain("openImport(true)");
    expect(app).toContain("openImport(false)");
    expect(app).toContain('if (wideViewport) openDock("watch");');
    expect(app).toContain("else setWatchlistOpen(true);");
  });
});

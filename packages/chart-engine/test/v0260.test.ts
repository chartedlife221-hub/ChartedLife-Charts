import { describe, expect, it } from "vitest";
import {
  defaultDockTab, shortcutAction, validateDockTab,
} from "../src/workspace.js";

const ev = (key: string, extra: object = {}) => ({
  key, ctrlKey: false, metaKey: false, altKey: false,
  targetTag: "BODY", targetEditable: false, ...extra,
});

describe("v0.26.0 D2 dock + focus logic", () => {
  it("dock default open only >=1600, stored choice wins", () => {
    expect(defaultDockTab(1920, undefined)).toBe("watch");
    expect(defaultDockTab(1600, undefined)).toBe("watch");
    expect(defaultDockTab(1599, undefined)).toBeNull();
    expect(defaultDockTab(1280, undefined)).toBeNull();
    expect(defaultDockTab(1920, "closed")).toBeNull();
    expect(defaultDockTab(1280, "alerts")).toBe("alerts");
  });
  it("validateDockTab accepts tabs/closed only", () => {
    expect(validateDockTab("clats")).toBe("clats");
    expect(validateDockTab("closed")).toBe("closed");
    expect(validateDockTab("nope")).toBeUndefined();
    expect(validateDockTab(null)).toBeUndefined();
    expect(validateDockTab(42)).toBeUndefined();
  });
  it("Shift+F focus, plain f stays Fibonacci, typing guard holds", () => {
    expect(shortcutAction(ev("F"))).toEqual({ type: "focus" });
    expect(shortcutAction(ev("f"))).toEqual({ type: "tool", tool: "fib" });
    expect(shortcutAction(ev("F", { targetTag: "INPUT" }))).toBeNull();
    expect(shortcutAction(ev("F", { ctrlKey: true }))).toBeNull();
  });
});

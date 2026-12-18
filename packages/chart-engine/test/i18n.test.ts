import { describe, expect, it } from "vitest";
import { LANGUAGES, languageDir, languageLocale, validateLanguage } from "../src/i18n.js";

describe("language", () => {
  it("accepts only en/ar from untrusted storage or cloud settings", () => {
    expect(validateLanguage("ar")).toBe("ar");
    expect(validateLanguage("en")).toBe("en");
    for (const bad of [undefined, null, "", "AR", "arabic", 1, {}, ["ar"]]) {
      expect(validateLanguage(bad)).toBe("en");
    }
    expect(validateLanguage("fr", "ar")).toBe("ar");
  });

  it("maps Arabic to RTL and English to LTR", () => {
    expect(languageDir("ar")).toBe("rtl");
    expect(languageDir("en")).toBe("ltr");
    expect(LANGUAGES).toEqual(["en", "ar"]);
  });

  it("keeps Latin digits for Arabic price formatting", () => {
    expect(languageLocale("ar")).toContain("nu-latn");
    expect(languageLocale("en")).toBe("en");
  });
});

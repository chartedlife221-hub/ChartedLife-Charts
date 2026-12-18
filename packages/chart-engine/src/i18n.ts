/** UI language: English (LTR) or Arabic (RTL). Chart canvas stays LTR. */
export type Language = "en" | "ar";

export const LANGUAGES: readonly Language[] = ["en", "ar"];

/** Untrusted stored/synced value -> a known language, else fallback. */
export function validateLanguage(value: unknown, fallback: Language = "en"): Language {
  return value === "ar" || value === "en" ? value : fallback;
}

export function languageDir(lang: Language): "ltr" | "rtl" {
  return lang === "ar" ? "rtl" : "ltr";
}

/** BCP-47 tag for Intl formatting (Latin digits keep prices readable). */
export function languageLocale(lang: Language): string {
  return lang === "ar" ? "ar-KW-u-nu-latn" : "en";
}

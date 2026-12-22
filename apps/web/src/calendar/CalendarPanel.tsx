// Economic calendar + news lite (v0.35.0). Honest lite, by design:
// no free source grants public display/redistribution rights for a
// full calendar or headlines at $0 (FRED is key-gated with
// third-party-permission + caching limits; commercial APIs gate
// display rights behind paid plans), and scraping would breach terms
// and republish copyrighted headlines. So this panel shows only
// *indicative* recurring-pattern dates computed on-device (engine
// macro.ts) and links out to official agency calendars / press
// pages. Nothing here is live, scraped, or republished.
import { useMemo } from "react";
import {
  OFFICIAL_MACRO_LINKS, languageDir, languageLocale, upcomingMacroEvents,
  type Language, type MacroRuleId,
} from "@chartedlife/chart-engine";

const LABELS = {
  en: {
    title: "Calendar & news (lite)",
    disclaimer:
      "Indicative recurring-pattern dates only — not live, not an official schedule. Holidays and agency changes move real releases; confirm every date at the official source. No headlines are republished here: news links open the official agency pages.",
    upcoming: "Upcoming pattern dates (indicative)",
    window: "indicative window",
    usual: "usually",
    officialCalendars: "Official calendars (authoritative dates)",
    officialNews: "Official news / press releases (headlines at source)",
    opensNewTab: "opens official site in a new tab",
    rules: {
      "us-jobless-claims": "US initial jobless claims (weekly pattern)",
      "us-employment-situation": "US Employment Situation / NFP (usually first Friday)",
      "us-cpi-window": "US CPI inflation (usually mid-month)",
      "us-ppi-window": "US PPI producer prices (usually mid-month)",
    } as Record<MacroRuleId, string>,
    links: {
      "bls-calendar": "BLS release schedule",
      "bea-schedule": "BEA release schedule (GDP, PCE)",
      "fomc-calendar": "FOMC meeting calendar",
      "fed-press": "Federal Reserve press releases",
      "bls-releases": "BLS news releases",
      "bea-news": "BEA news",
    } as Record<string, string>,
  },
  ar: {
    title: "التقويم والأخبار (مبسّط)",
    disclaimer:
      "تواريخ نمطية متكررة استرشادية فقط — ليست حية وليست جدولًا رسميًا. العطلات وتغييرات الجهات تنقل مواعيد الإصدار الحقيقية؛ أكّد كل تاريخ من المصدر الرسمي. لا تُعاد نشر أي عناوين هنا: روابط الأخبار تفتح صفحات الجهات الرسمية.",
    upcoming: "تواريخ النمط القادمة (استرشادية)",
    window: "نافذة استرشادية",
    usual: "عادةً",
    officialCalendars: "التقويمات الرسمية (التواريخ المعتمدة)",
    officialNews: "الأخبار / البيانات الرسمية (العناوين عند المصدر)",
    opensNewTab: "يفتح الموقع الرسمي في علامة تبويب جديدة",
    rules: {
      "us-jobless-claims": "طلبات إعانة البطالة الأمريكية الأولية (نمط أسبوعي)",
      "us-employment-situation": "تقرير الوظائف الأمريكي / NFP (عادةً أول جمعة)",
      "us-cpi-window": "تضخم أسعار المستهلك الأمريكي CPI (عادةً منتصف الشهر)",
      "us-ppi-window": "أسعار المنتجين الأمريكية PPI (عادةً منتصف الشهر)",
    } as Record<MacroRuleId, string>,
    links: {
      "bls-calendar": "جدول إصدارات BLS",
      "bea-schedule": "جدول إصدارات BEA (الناتج المحلي، PCE)",
      "fomc-calendar": "تقويم اجتماعات FOMC",
      "fed-press": "بيانات الاحتياطي الفيدرالي الصحفية",
      "bls-releases": "إصدارات BLS الإخبارية",
      "bea-news": "أخبار BEA",
    } as Record<string, string>,
  },
} as const;

export function CalendarPanel(props: { lang?: Language; nowMs?: number }) {
  const lang = props.lang ?? "en";
  const t = LABELS[lang === "ar" ? "ar" : "en"];
  const locale = languageLocale(lang);
  const events = useMemo(
    () => upcomingMacroEvents(props.nowMs ?? Date.now(), 12),
    [props.nowMs],
  );
  const fmtDay = (ms: number) => new Date(ms).toLocaleDateString(locale, {
    weekday: "short", month: "short", day: "numeric", timeZone: "Asia/Kuwait",
  });
  const calendars = OFFICIAL_MACRO_LINKS.filter((l) => l.kind === "calendar");
  const news = OFFICIAL_MACRO_LINKS.filter((l) => l.kind === "news");
  const linkList = (links: typeof calendars) => (
    <ul className="calendar-links">
      {links.map((l) => (
        <li key={l.id}>
          <a href={l.url} target="_blank" rel="noopener noreferrer"
            aria-label={`${t.links[l.id]} — ${l.agency} (${t.opensNewTab})`}>
            {t.links[l.id]} <span aria-hidden="true">↗</span>
          </a>
          <span className="calendar-agency">{l.agency}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="calendar-panel" dir={languageDir(lang)} aria-label={t.title}>
      <p className="calendar-disclaimer" role="note">{t.disclaimer}</p>
      <h3 className="calendar-heading">{t.upcoming}</h3>
      <ul className="calendar-events">
        {events.map((e) => (
          <li key={`${e.ruleId}-${e.atMs}`} className="calendar-event">
            <span className="calendar-event-name">{t.rules[e.ruleId]}</span>
            <span className="calendar-event-when">
              <bdi>{fmtDay(e.atMs)}</bdi>
              {e.windowEndMs ? <> – <bdi>{fmtDay(e.windowEndMs)}</bdi>
                {" "}({t.window})</> : null}
              {" · "}{t.usual} <bdi dir="ltr">{e.usualTimeEt}</bdi>
              {" · "}<bdi dir="ltr">{e.agency}</bdi>
            </span>
          </li>
        ))}
      </ul>
      <h3 className="calendar-heading">{t.officialCalendars}</h3>
      {linkList(calendars)}
      <h3 className="calendar-heading">{t.officialNews}</h3>
      {linkList(news)}
    </section>
  );
}

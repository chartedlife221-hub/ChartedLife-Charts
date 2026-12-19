/**
 * Ask CLATS: turn a typed trading request into a plan, and a plan plus
 * analysis results into a plain-words answer and chart marks.
 *
 * Rule-based and offline on purpose (no language model, no API key). It
 * only handles chart and trading-analysis requests; anything else gets a
 * polite refusal. It never tells the user to buy or sell.
 */
import { fmtPrice, type ClatsAnalysis, type ClatsMark } from "./marks.js";
import type { LinesAnalysis } from "./lines.js";

export type AskTimeframe = "1m" | "3m" | "5m" | "15m" | "30m" | "1h" | "2h" | "4h" | "6h" | "12h" | "1d" | "1w";
export type AskTopic = "levels" | "trendlines" | "channel" | "zones" | "gaps" | "liquidity" | "structure";

export interface AskRequest {
  kind: "draw" | "full" | "clear" | "help" | "advice" | "off-topic" | "unsupported-timeframe" | "unsupported-symbol";
  /** For levels: which side was asked. "both" unless only support/resistance named. */
  levelSide?: "support" | "resistance" | "both";
  unknownSymbol?: string;
  topics: AskTopic[];
  /** Timeframes the user named, highest first. Empty means "the chart's timeframe". */
  timeframes: AskTimeframe[];
  /** A symbol the user named (Binance pair), if any. */
  symbol?: string;
  /** The user also asked whether to buy or sell. */
  askedAdvice: boolean;
  /** What the user typed that we can't serve, e.g. "1w". */
  unsupported?: string;
}

const TF_ORDER: AskTimeframe[] = ["1w", "1d", "12h", "6h", "4h", "2h", "1h", "30m", "15m", "5m", "3m", "1m"];
export const TF_LABEL: Record<AskTimeframe, string> = {
  "1m": "1m", "3m": "3m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1H",
  "2h": "2H", "4h": "4H", "6h": "6H", "12h": "12H", "1d": "1D", "1w": "1W",
};
export const FULL_ANALYSIS_TIMEFRAMES: AskTimeframe[] = ["1d", "4h", "1h", "15m"];

const TOPIC_PATTERNS: [AskTopic, RegExp][] = [
  ["levels", /\b(support|resistance|s ?\/ ?r|s ?& ?r|s and r|sr|key levels?|levels?|horizontal)\b/],
  ["trendlines", /\b(trend ?lines?|tl)\b/],
  ["channel", /\b(channels?|parallel|parrel|paralel)\b/],
  ["zones", /\b(order ?blocks?|obs?|zones?|demand|supply)\b/],
  ["gaps", /\b(fvgs?|fair value gaps?|imbalances?|gaps?)\b/],
  ["liquidity", /\b(liquidity|equal highs?|equal lows?|eqh|eql)\b/],
  ["structure", /\b(structure|bos|choch|break of structure|change of character|trend(?! ?lines?)|bullish|bearish|direction)\b/],
];

const FULL = /\b(full|complete|analy[sz]e|analy[sz]is|overview|everything|summary|summari[sz]e|all)\b/;
const CLEAR = /\b(clear|remove|delete|erase|reset|hide)\b/;
const HELP = /\b(help|what can you do|commands?|how do i use|examples?)\b/;
const ADVICE =
  /\b(buy|sell|go long|go short|long or short|entry|entries|enter|stop ?loss|take ?profit|tp|sl|signals?|should i|profit|leverage)\b/;

const SYMBOLS: [RegExp, string][] = [
  [/\b(gold|xau|xauusd|xauusdt)\b/, "XAUUSDT"],
  [/\b(paxg)\b/, "PAXGUSDT"],
  [/\b(btc|bitcoin|btcusdt)\b/, "BTCUSDT"],
  [/\b(eth|ethereum|ethusdt)\b/, "ETHUSDT"],
];

function toTimeframe(n: number, unit: "m" | "h" | "d" | "w"): AskTimeframe | null {
  const key = `${n}${unit}`;
  return (["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d", "1w"] as string[]).includes(key) ? (key as AskTimeframe) : null;
}

const UNIT: Record<string, "m" | "h" | "d" | "w"> = {
  m: "m", min: "m", mins: "m", minute: "m", minutes: "m",
  h: "h", hr: "h", hrs: "h", hour: "h", hours: "h",
  d: "d", day: "d", days: "d",
  w: "w", wk: "w", week: "w", weeks: "w",
};

/** Read a typed request. Pure and deterministic. */
export function parseAsk(input: string): AskRequest {
  const text = ` ${input.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ")} `;
  const req: AskRequest = { kind: "off-topic", topics: [], timeframes: [], askedAdvice: ADVICE.test(text) };

  for (const [re, pair] of SYMBOLS) if (re.test(text)) { req.symbol = pair; break; }

  const tfs = new Set<AskTimeframe>();
  const unitWords = Object.keys(UNIT).join("|");
  for (const m of text.matchAll(new RegExp(`\\b(\\d{1,3}) ?(${unitWords})\\b`, "g"))) {
    const tf = toTimeframe(Number(m[1]), UNIT[m[2]!]!);
    if (tf) tfs.add(tf);
    else req.unsupported ??= `${m[1]}${UNIT[m[2]!]}`;
  }
  for (const m of text.matchAll(/\b([mhdw])(\d{1,3})\b/g)) {
    const tf = toTimeframe(Number(m[2]), m[1] as "m" | "h" | "d" | "w");
    if (tf) tfs.add(tf);
    else req.unsupported ??= `${m[2]}${m[1]}`;
  }
  if (/\bhourly\b/.test(text)) tfs.add("1h");
  if (/\bdaily\b/.test(text)) tfs.add("1d");
  if (/\bweekly\b/.test(text)) tfs.add("1w");
  if (/\bmonthly\b/.test(text)) req.unsupported ??= "monthly";
  req.timeframes = TF_ORDER.filter((t) => tfs.has(t));

  req.topics = TOPIC_PATTERNS.filter(([, re]) => re.test(text)).map(([t]) => t);
  const ARABIC: [AskTopic, RegExp][] = [
    ["levels", /(دعم|مقاومة|مقاومه|مستويات)/],
    ["trendlines", /(خطوط الاتجاه|خط الاتجاه|ترند)/],
    ["channel", /(قناة|قناه)/],
    ["zones", /(مناطق|منطقة طلب|منطقة عرض|طلب وعرض)/],
    ["gaps", /(فجوة|فجوه)/],
    ["liquidity", /(سيولة|سيوله)/],
    ["structure", /(هيكل|بنية السوق|بنيه السوق)/],
  ];
  for (const [t, re] of ARABIC) if (re.test(text) && !req.topics.includes(t)) req.topics.push(t);
  const wantsSupport = /\bsupport\b/.test(text) || /دعم/.test(text);
  const wantsResistance = /\bresistance\b/.test(text) || /(مقاومة|مقاومه)/.test(text);
  req.levelSide = wantsSupport && !wantsResistance ? "support" : wantsResistance && !wantsSupport ? "resistance" : "both";
  if (!req.symbol) {
    const known = /\b(sol|solana|xrp|ada|cardano|doge|dogecoin|avax|link|chainlink|dot|polkadot|ltc|litecoin|near|atom|uni|trx|shib|pepe|bnb)\b/.exec(text);
    const pair = /\b([a-z]{2,12}usdt)\b/.exec(text);
    if (known) req.unknownSymbol = known[1]!.toUpperCase();
    else if (pair) req.unknownSymbol = pair[1]!.toUpperCase();
  }
  const wantsFull = FULL.test(text) || /(تحليل كامل|تحليل شامل)/.test(text);

  if ((CLEAR.test(text) || /(امسح|احذف|إزالة|ازالة)/.test(text)) && (req.topics.length > 0 || /\b(marks?|drawings?|lines?|chart|it|them|everything|all)\b/.test(text))) {
    req.kind = "clear";
  } else if (req.unknownSymbol) {
    req.kind = "unsupported-symbol";
  } else if (req.unsupported && req.timeframes.length === 0) {
    req.kind = "unsupported-timeframe";
  } else if (req.topics.length > 0) {
    req.kind = "draw";
  } else if (wantsFull) {
    req.kind = "full";
  } else if (req.askedAdvice) {
    req.kind = "advice";
  } else if (HELP.test(text)) {
    req.kind = "help";
  }
  return req;
}

export const ASK_HELP = [
  "I can read the chart and draw on it. Try:",
  "• \"4H support and resistance\"",
  "• \"Trendlines on 1D\"",
  "• \"Draw a channel\"",
  "• \"Order blocks and FVG on 15m\"",
  "• \"Liquidity\" or \"Structure on 1H\"",
  "• \"Full analysis\"",
  "• \"Clear\" to remove what I drew",
  "Timeframes: 1m, 5m, 15m, 1H, 4H, 1D.",
];

export const ASK_DISCLAIMER = "CLATS describes the chart. It does not tell you to buy or sell.";

/** Replies that need no candles. Returns null when analysis is needed. */
export function quickReply(req: AskRequest): string[] | null {
  switch (req.kind) {
    case "help":
      return ASK_HELP;
    case "off-topic":
      return ["I only help with this chart and trading analysis, so I can't answer that.", ...ASK_HELP];
    case "advice":
      return [
        "I can't tell you to buy or sell, or give entries, stops or targets.",
        "I can show you what the chart is doing. Try \"full analysis\" or \"4H support and resistance\".",
      ];
    case "unsupported-symbol":
      return [`I can't read ${req.unknownSymbol} yet — I only read GOLD, BTC, ETH and PAXG charts. Switch the chart first, then ask again.`];
    case "unsupported-timeframe":
      return [`${req.unsupported} isn't available yet. Timeframes: 1m, 5m, 15m, 1H, 4H, 1D.`];
    default:
      return null;
  }
}

/** Timeframes whose candles are needed to answer a request. */
export function timeframesFor(req: AskRequest, chartTf: AskTimeframe): AskTimeframe[] {
  if (req.timeframes.length > 0) return req.timeframes;
  if (req.kind === "full") {
    return TF_ORDER.filter((t) => FULL_ANALYSIS_TIMEFRAMES.includes(t) || t === chartTf);
  }
  return [chartTf];
}

export interface TimeframeResult {
  analysis: ClatsAnalysis;
  lines: LinesAnalysis;
}

export interface AskAnswer {
  lines: string[];
  marks: ClatsMark[];
}

const TOPIC_TYPES: Record<Exclude<AskTopic, "trendlines" | "channel">, ClatsMark["type"][]> = {
  levels: ["LEVEL"],
  zones: ["ORDER_BLOCK"],
  gaps: ["FVG"],
  liquidity: ["LIQUIDITY"],
  structure: ["BOS", "CHOCH"],
};

function tagged(marks: readonly ClatsMark[], tf: AskTimeframe): ClatsMark[] {
  return marks.map((m) => ({ ...m, id: `${tf}:${m.id}`, label: `${TF_LABEL[tf]} ${m.label}` }));
}

function marksFor(topic: AskTopic, r: TimeframeResult, side: AskRequest["levelSide"] = "both"): ClatsMark[] {
  if (topic === "trendlines") return r.lines.trendlines;
  if (topic === "channel") return r.lines.channel ? [r.lines.channel] : [];
  const types = TOPIC_TYPES[topic];
  // Structure labels are past breaks by nature; other kinds keep only live zones.
  return r.analysis.marks.filter(
    (m) => types.includes(m.type) && (topic === "structure" || m.status !== "broken") &&
      (topic !== "levels" || side === "both" || (side === "support" ? m.side === "demand" : m.side === "supply")),
  );
}

function structureLine(tf: AskTimeframe, a: ClatsAnalysis): string {
  if (a.marks.length === 0 && a.notes.length > 0) return `${TF_LABEL[tf]}: ${a.notes[0]}`;
  const ev = a.events.at(-1);
  const state = a.structure === "undetermined" ? "not clear yet" : a.structure === "up" ? "up" : "down";
  const last = ev
    ? `, last ${ev.type === "CHOCH" ? "change of character" : "break of structure"} ${ev.dir === "up" ? "above" : "below"} ${fmtPrice(ev.swing.price)}`
    : "";
  return `${TF_LABEL[tf]} structure: ${state}${last}.`;
}

function levelLine(tf: AskTimeframe, a: ClatsAnalysis, side: AskRequest["levelSide"] = "both"): string {
  const lv = a.marks.filter((m) => m.type === "LEVEL");
  const sup = lv.filter((m) => m.label.startsWith("S")).map((m) => fmtPrice(m.a.price));
  const res = lv.filter((m) => m.label.startsWith("R")).map((m) => fmtPrice(m.a.price));
  if (side === "support") return sup.length ? `${TF_LABEL[tf]} support below price: ${sup.join(", ")}.` : `${TF_LABEL[tf]}: no support below price with two or more turns yet.`;
  if (side === "resistance") return res.length ? `${TF_LABEL[tf]} resistance above price: ${res.join(", ")}.` : `${TF_LABEL[tf]}: no resistance above price with two or more turns yet.`;
  if (sup.length + res.length === 0) return `${TF_LABEL[tf]}: no support or resistance with two or more turns yet.`;
  const parts = [];
  if (sup.length) parts.push(`support ${sup.join(", ")}`);
  if (res.length) parts.push(`resistance ${res.join(", ")}`);
  return `${TF_LABEL[tf]} levels: ${parts.join("; ")}.`;
}

function trendLine(tf: AskTimeframe, l: LinesAnalysis): string {
  if (l.trendlines.length === 0) return `${TF_LABEL[tf]}: ${l.notes[0] ?? "no clean trendline right now."}`;
  return `${TF_LABEL[tf]} trendlines: ` + l.trendlines
    .map((m) =>
      `${m.label.replace(" TL", "").toLowerCase()} line along swing ${m.side === "demand" ? "lows" : "highs"}, ` +
      `now near ${fmtPrice(m.b.price)} (${m.reason.match(/through (\d+)/)?.[1] ?? 2} touches)`)
    .join("; ") + ".";
}

function channelLine(tf: AskTimeframe, l: LinesAnalysis): string {
  if (!l.channel) return `${TF_LABEL[tf]}: no clean channel right now.`;
  const ch = l.channel;
  const top = Math.max(ch.b.price, ch.b.price + (ch.c!.price - ch.a.price));
  const bottom = Math.min(ch.b.price, ch.b.price + (ch.c!.price - ch.a.price));
  return `${TF_LABEL[tf]} ${ch.label.toLowerCase()}: now between ${fmtPrice(bottom)} and ${fmtPrice(top)}.`;
}

function zoneLine(tf: AskTimeframe, a: ClatsAnalysis, type: ClatsMark["type"], name: string): string {
  const z = a.marks.filter((m) => m.type === type && m.status !== "broken");
  if (z.length === 0) return `${TF_LABEL[tf]}: no active ${name}.`;
  const fresh = z.filter((m) => m.status === "fresh").length;
  const ranges = z.slice(-3).map((m) => `${fmtPrice(Math.min(m.a.price, m.b.price))}–${fmtPrice(Math.max(m.a.price, m.b.price))}`);
  return `${TF_LABEL[tf]} ${name}: ${z.length} active (${fresh} not yet revisited), latest ${ranges.join(", ")}.`;
}

function liquidityLine(tf: AskTimeframe, a: ClatsAnalysis): string {
  const z = a.marks.filter((m) => m.type === "LIQUIDITY");
  if (z.length === 0) return `${TF_LABEL[tf]}: no untouched equal highs or lows.`;
  const pools = [...new Set(z.map((m) => `${m.label} ${fmtPrice(m.a.price)}`))];
  return `${TF_LABEL[tf]} liquidity: ${pools.join(", ")}.`;
}

function topicLine(topic: AskTopic, tf: AskTimeframe, r: TimeframeResult, side: AskRequest["levelSide"] = "both"): string {
  switch (topic) {
    case "levels": return levelLine(tf, r.analysis, side);
    case "trendlines": return trendLine(tf, r.lines);
    case "channel": return channelLine(tf, r.lines);
    case "zones": return zoneLine(tf, r.analysis, "ORDER_BLOCK", "order blocks");
    case "gaps": return zoneLine(tf, r.analysis, "FVG", "fair value gaps");
    case "liquidity": return liquidityLine(tf, r.analysis);
    case "structure": return structureLine(tf, r.analysis);
  }
}

/**
 * Build the answer from analysis results keyed by timeframe. For a full
 * analysis: structure and levels on every timeframe, trendlines on the
 * middle one, zones and liquidity on the chart's timeframe.
 */
export function answerAsk(
  req: AskRequest,
  results: Partial<Record<AskTimeframe, TimeframeResult>>,
  chartTf: AskTimeframe,
): AskAnswer {
  const lines: string[] = [];
  const marks: ClatsMark[] = [];
  const tfs = timeframesFor(req, chartTf).filter((t) => results[t]);
  if (req.kind === "draw") {
    for (const tf of tfs) {
      const r = results[tf]!;
      for (const topic of req.topics) {
        lines.push(topicLine(topic, tf, r, req.levelSide));
        marks.push(...tagged(marksFor(topic, r, req.levelSide), tf));
      }
    }
  } else if (req.kind === "full") {
    const lineTf = tfs.includes("4h") ? "4h" : tfs[0];
    const zoneTf = tfs.includes(chartTf) ? chartTf : tfs.at(-1);
    for (const tf of tfs) {
      const r = results[tf]!;
      lines.push(structureLine(tf, r.analysis));
      lines.push(levelLine(tf, r.analysis));
      if (tf === "1d" || tf === "4h") marks.push(...tagged(marksFor("levels", r), tf));
    }
    if (lineTf && results[lineTf]) {
      lines.push(trendLine(lineTf, results[lineTf]!.lines));
      marks.push(...tagged(marksFor("trendlines", results[lineTf]!), lineTf));
    }
    if (zoneTf && results[zoneTf]) {
      const r = results[zoneTf]!;
      lines.push(zoneLine(zoneTf, r.analysis, "ORDER_BLOCK", "order blocks"));
      lines.push(liquidityLine(zoneTf, r.analysis));
      marks.push(...tagged([...marksFor("zones", r), ...marksFor("liquidity", r)], zoneTf));
      if (!tfs.includes("1d") && !tfs.includes("4h")) marks.push(...tagged(marksFor("levels", r), zoneTf));
    }
  }
  if (lines.length > 0 && req.unsupported) lines.unshift(`${req.unsupported} isn't available yet, so I read the timeframe you named that is.`);
  if (lines.length > 0) {
    if (req.askedAdvice) lines.push("I can't tell you to buy or sell. This only describes the chart.");
    lines.push(ASK_DISCLAIMER);
  }
  // One mark per id: the same level asked twice is drawn once.
  const seen = new Set<string>();
  return { lines, marks: marks.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))) };
}

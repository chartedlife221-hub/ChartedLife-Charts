// Discovery helpers: symbol search aliases (English + Arabic) and
// nearest-level distance for drawings / CLATS levels. Pure, no deps.
//
// Honesty note: aliases only cover symbols that are actually listed
// (with a feed or an honestly labelled proxy). Unlisted instruments
// must not resolve until they are listed.

/**
 * Normalize a search query for alias lookup: trim, lowercase, strip
 * Arabic diacritics (harakat/tanwin/shadda, superscript alef, Quranic
 * marks) and tatweel, and unify letter variants إ/أ/آ/ٱ -> ا,
 * ة -> ه, ى -> ي. Internal whitespace runs collapse to one space.
 */
export function normalizeSearchQuery(q: string): string {
  return q
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // diacritics
    .replace(/\u0640/g, "") // tatweel
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");
}

/**
 * Normalized alias -> symbol key. Every key is already in
 * normalizeSearchQuery form (e.g. إيثيريوم is stored as ايثيريوم),
 * so ة/ه, إ/ا and diacritic variants of a
 * query all land on the same entry. Only listed symbols appear.
 */
export const SEARCH_ALIASES: Record<string, string> = {
  // Gold
  gold: "GOLD",
  xau: "GOLD",
  xauusd: "GOLD",
  "الذهب": "GOLD",
  "ذهب": "GOLD",
  "دهب": "GOLD",
  "الدهب": "GOLD",
  // Bitcoin
  bitcoin: "BTCUSDT",
  btc: "BTCUSDT",
  "بيتكوين": "BTCUSDT",
  "البيتكوين": "BTCUSDT",
  "بتكوين": "BTCUSDT",
  "البتكوين": "BTCUSDT",
  // Ethereum (ايثريوم and ايثيريوم are both common spellings)
  ethereum: "ETHUSDT",
  eth: "ETHUSDT",
  "ايثريوم": "ETHUSDT",
  "الايثريوم": "ETHUSDT",
  "ايثيريوم": "ETHUSDT",
  "الايثيريوم": "ETHUSDT",
  // Solana
  solana: "SOLUSDT",
  sol: "SOLUSDT",
  "سولانا": "SOLUSDT",
  "السولانا": "SOLUSDT",
  // XRP / Ripple
  xrp: "XRPUSDT",
  ripple: "XRPUSDT",
  "ريبل": "XRPUSDT",
  "الريبل": "XRPUSDT",
  // Dogecoin
  dogecoin: "DOGEUSDT",
  doge: "DOGEUSDT",
  "دوجكوين": "DOGEUSDT",
  "الدوجكوين": "DOGEUSDT",
  "دوج": "DOGEUSDT",
  "الدوج": "DOGEUSDT",
  // Curated majors (v0.22.0): English names + common Arabic spellings,
  // each Arabic name with and without the definite article ال (users
  // type both الكاردانو and كاردانو; Arabic matching is exact-only).
  // Every target is a curated builtin; catalog-only pairs are found by
  // ticker search, not invented aliases.
  binancecoin: "BNBUSDT",
  bnb: "BNBUSDT",
  cardano: "ADAUSDT",
  "كاردانو": "ADAUSDT",
  "الكاردانو": "ADAUSDT",
  tron: "TRXUSDT",
  "ترون": "TRXUSDT",
  "الترون": "TRXUSDT",
  avalanche: "AVAXUSDT",
  "افالانش": "AVAXUSDT",
  "الافالانش": "AVAXUSDT",
  chainlink: "LINKUSDT",
  "تشين لينك": "LINKUSDT",
  "التشين لينك": "LINKUSDT",
  polkadot: "DOTUSDT",
  "بولكادوت": "DOTUSDT",
  "البولكادوت": "DOTUSDT",
  litecoin: "LTCUSDT",
  "لايتكوين": "LTCUSDT",
  "اللايتكوين": "LTCUSDT",
  near: "NEARUSDT",
  uniswap: "UNIUSDT",
  cosmos: "ATOMUSDT",
  filecoin: "FILUSDT",
  aptos: "APTUSDT",
  arbitrum: "ARBUSDT",
  optimism: "OPUSDT",
  injective: "INJUSDT",
  sui: "SUIUSDT",
  pepe: "PEPEUSDT",
  "بيبي": "PEPEUSDT",
  "البيبي": "PEPEUSDT",
  shiba: "SHIBUSDT",
  "شيبا": "SHIBUSDT",
  "الشيبا": "SHIBUSDT",
  stellar: "XLMUSDT",
  hedera: "HBARUSDT",
  aave: "AAVEUSDT",
  // Gold tokens (honest labels live in the web symbol notes; the
  // GOLD alias above still resolves to perp + PAXG + XAUT together).
  paxg: "PAXGUSDT",
  xaut: "XAUTUSDT",
};

/**
 * Resolve a query to a symbol key, or null. Deterministic rules:
 * 1. Exact match on the normalized query.
 * 2. Otherwise, for a latin/digit query of >= 3 chars, prefix match:
 *    aliases starting with the query. If they all point at one symbol,
 *    that symbol wins; if they point at several, null (never guess).
 * Arabic queries match exactly only (after normalization).
 */
export function resolveSearchAlias(q: string): string | null {
  const query = normalizeSearchQuery(q);
  if (query === "") return null;
  const exact = SEARCH_ALIASES[query];
  if (exact !== undefined) return exact;
  if (query.length < 3 || !/^[a-z0-9 ]+$/.test(query)) return null;
  let found: string | null = null;
  for (const [alias, symbol] of Object.entries(SEARCH_ALIASES)) {
    if (!alias.startsWith(query)) continue;
    if (found === null) found = symbol;
    else if (found !== symbol) return null; // ambiguous prefix
  }
  return found;
}

export interface LevelRef {
  price: number;
  label?: string;
  source: "drawing" | "clats";
}

export interface NearestLevel {
  level: LevelRef;
  /** Signed distance in points: level.price - price. */
  distance: number;
  absDistance: number;
  direction: "above" | "below" | "at";
}

/**
 * Nearest level to `price` by absolute distance, or null when the
 * price is invalid or no level has a finite, positive price.
 * Ties (equidistant above/below) keep the earliest level in input
 * order, so the result is deterministic for a given list.
 */
export function nearestLevel(
  price: number,
  levels: readonly LevelRef[],
): NearestLevel | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  let best: NearestLevel | null = null;
  for (const level of levels) {
    if (!Number.isFinite(level.price) || level.price <= 0) continue;
    const distance = level.price - price;
    const absDistance = Math.abs(distance);
    if (best !== null && absDistance >= best.absDistance) continue;
    best = {
      level,
      distance,
      absDistance,
      direction: distance > 0 ? "above" : distance < 0 ? "below" : "at",
    };
  }
  return best;
}

/**
 * Format an absolute distance in points: >= 10 with one decimal,
 * < 10 with two decimals, trailing zeros (and a bare dot) trimmed
 * either way — 12.44 -> "12.4", 100 -> "100", 0.5 -> "0.5",
 * 0.05 -> "0.05", 0 -> "0". A tiny non-zero distance that would
 * round to "0" reads "<0.01" instead of pretending to be zero.
 * Non-finite input -> "—" (caller should hide it). No thousands
 * separators, so the string stays plain and parseable.
 */
export function formatDistance(abs: number): string {
  if (!Number.isFinite(abs)) return "—";
  const value = Math.abs(abs);
  if (value > 0 && value < 0.005) return "<0.01";
  const fixed = value >= 10 ? value.toFixed(1) : value.toFixed(2);
  return fixed.replace(/\.?0+$/, "");
}

/**
 * Price to prefill when creating an alert from a level: validates
 * finite > 0 (else null) and rounds to a sensible precision —
 * >= 100: 2dp, >= 1: 4dp, below 1: 6dp. A value so small it
 * rounds to zero returns null rather than a bogus 0 alert price.
 */
export function alertPriceForLevel(price: number): number | null {
  if (!Number.isFinite(price) || price <= 0) return null;
  const dp = price >= 100 ? 2 : price >= 1 ? 4 : 6;
  const rounded = Number(price.toFixed(dp));
  return rounded > 0 ? rounded : null;
}

/**
 * Price of a straight line through anchors a->b at `timeMs`,
 * interpolating between them and extrapolating beyond either end.
 * Used for a trendline "alert me here": the alert is a static
 * snapshot at the latest candle's time, it does not follow the line.
 * Null for non-finite input, non-positive prices, a vertical line
 * (a.time === b.time with different prices), or a result <= 0.
 */
export function trendlinePriceAtTime(
  a: { time: number; price: number },
  b: { time: number; price: number },
  timeMs: number,
): number | null {
  if (![a.time, a.price, b.time, b.price, timeMs].every(Number.isFinite)) return null;
  if (a.price <= 0 || b.price <= 0) return null;
  if (a.time === b.time) return a.price === b.price ? a.price : null;
  const price = a.price + ((b.price - a.price) * (timeMs - a.time)) / (b.time - a.time);
  return Number.isFinite(price) && price > 0 ? price : null;
}

export interface ZoneEdge { price: number; edge: "top" | "bottom" | "level" }

/**
 * Which horizontal edge of a rectangle/zone an alert uses: the edge
 * nearest `currentPrice` (top = higher price, bottom = lower).
 * Equal edges collapse to "level". Null on invalid prices.
 */
export function nearestZoneEdge(
  aPrice: number, bPrice: number, currentPrice: number,
): ZoneEdge | null {
  if (![aPrice, bPrice, currentPrice].every((v) => Number.isFinite(v) && v > 0)) return null;
  const top = Math.max(aPrice, bPrice);
  const bottom = Math.min(aPrice, bPrice);
  if (top === bottom) return { price: top, edge: "level" };
  return Math.abs(top - currentPrice) <= Math.abs(bottom - currentPrice)
    ? { price: top, edge: "top" }
    : { price: bottom, edge: "bottom" };
}

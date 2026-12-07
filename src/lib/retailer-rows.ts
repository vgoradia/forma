import { RETAILER_DOMAINS } from "./product-links";
import { sanitizeLabel } from "./product-label";
import { formatPrice } from "./utils";

const PRETTY_NAMES: Record<string, string> = {
  hm: "H&M",
  "h&m": "H&M",
  jcrew: "J.Crew",
  "j.crew": "J.Crew",
  ssense: "SSENSE",
  asos: "ASOS",
  "the realreal": "The RealReal",
  therealreal: "The RealReal",
};

export interface RetailerPriceFields {
  retailer: string;
  price: number;
  url?: string;
  priceHigh?: number;
}

export function normalizeRetailerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function prettyRetailerKey(key: string): string {
  if (PRETTY_NAMES[key]) return PRETTY_NAMES[key];
  return key.replace(/(^|\s|-)([a-z])/g, (_lead, boundary: string, char: string) => boundary + char.toUpperCase());
}

/** "Nordstrom" from https://www.nordstrom.com/s/dress, or "" when the URL has no hostname. */
export function retailerNameFromUrl(url: string | undefined | null): string {
  if (!url || url === "#") return "";
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
  if (!host || host === "localhost" || host.endsWith(".local")) return "";

  const matches = Object.entries(RETAILER_DOMAINS).filter(
    ([, domain]) => host === domain || host.endsWith(`.${domain}`)
  );
  if (matches.length > 0) {
    const key = matches
      .map(([name]) => name)
      .sort((a, b) => {
        const score = (value: string) =>
          (value.includes(" ") ? 20 : 0) + (value.includes("&") ? 10 : 0) + value.length;
        return score(b) - score(a);
      })[0];
    return key ? prettyRetailerKey(key) : "";
  }

  const labels = host.split(".").filter(Boolean);
  const sld = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
  if (!sld || /^(com|net|org|co|shop|store|www|m)$/.test(sld)) return "";
  return prettyRetailerKey(sld.replace(/[-_]+/g, " "));
}

const GENERIC_RETAILER_TOKENS = new Set([
  "us",
  "uk",
  "eu",
  "ca",
  "au",
  "de",
  "fr",
  "es",
  "it",
  "nl",
  "jp",
  "cn",
  "gb",
  "ie",
  "en",
  "shop",
  "store",
  "www",
  "web",
  "m",
  "co",
  "the",
  "com",
  "net",
  "org",
  "online",
  "official",
  "global",
  "intl",
  "international",
  "app",
  "mobile",
  "marketplace",
  "google",
  "shopping",
]);

/** Real short names. A 2-letter token is otherwise a country code or a bad hostname slice. */
const SHORT_RETAILER_ALLOW = new Set(["h&m", "hm"]);

/** "Us", "UK", "Shop", and other labels that are not a store. */
export function isJunkRetailerLabel(value: string): boolean {
  const key = value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!key) return true;
  if (SHORT_RETAILER_ALLOW.has(key)) return false;
  const letters = key.replace(/[^a-z]/g, "");
  if (letters.length <= 2) return true;
  return GENERIC_RETAILER_TOKENS.has(key) || GENERIC_RETAILER_TOKENS.has(letters);
}

/**
 * A store name safe to render. Junk labels such as "Us" fall back to the
 * hostname's brand, then to the fallback, and otherwise to "".
 */
export function retailerLabelFromSource(source: unknown, url?: string | null, fallback?: unknown): string {
  const fromName = sanitizeLabel(source);
  if (fromName && !isJunkRetailerLabel(fromName)) return fromName;
  const fromUrl = retailerNameFromUrl(url);
  if (fromUrl && !isJunkRetailerLabel(fromUrl)) return fromUrl;
  const fromFallback = sanitizeLabel(fallback);
  if (fromFallback && !isJunkRetailerLabel(fromFallback)) return fromFallback;
  return "";
}

/** A store name safe to render, using the hostname when the label is blank or junk. */
export function resolveRetailerLabel(retailer: unknown, url?: unknown): string {
  return retailerLabelFromSource(retailer, typeof url === "string" ? url : undefined);
}

function preferredRetailerLabel(labels: string[]): string {
  const cleaned = labels.map((label) => label.trim().replace(/\s+/g, " ")).filter(Boolean);
  const mixed = cleaned.filter((label) => label !== label.toUpperCase() && /[A-Z]/.test(label));
  const pool = mixed.length > 0 ? mixed : cleaned;
  pool.sort((a, b) => (b.match(/[A-Z]/g)?.length ?? 0) - (a.match(/[A-Z]/g)?.length ?? 0));
  return pool[0] ?? "";
}

function collapseGroup<T extends RetailerPriceFields>(rows: T[]): T {
  const priced = rows.flatMap((row) => {
    const values = [row.price];
    if (row.priceHigh && row.priceHigh > row.price) values.push(row.priceHigh);
    return values.filter((value) => Number.isFinite(value) && value > 0);
  });
  const cheapest = rows.reduce((best, row) => (row.price < best.price ? row : best));
  if (priced.length === 0) {
    return {
      ...cheapest,
      retailer: preferredRetailerLabel(rows.map((row) => row.retailer)),
      priceHigh: undefined,
    } as T;
  }
  const min = Math.min(...priced);
  const max = Math.max(...priced);
  const urlCarrier =
    rows.find((row) => row.price === min && row.url && row.url !== "#") ??
    rows.find((row) => row.url && row.url !== "#");
  const priceHigh = max - min >= 0.5 ? max : undefined;
  return {
    ...cheapest,
    retailer: preferredRetailerLabel(rows.map((row) => row.retailer)),
    price: min,
    url: urlCarrier?.url || cheapest.url,
    priceHigh,
  } as T;
}

/**
 * One row per retailer. Blank names are filled from the URL or dropped.
 * Differing quotes become a low–high range; identical quotes stay a single price.
 */
export function collapseRetailerPrices<T extends RetailerPriceFields>(rows: readonly T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const retailer = resolveRetailerLabel(row.retailer, row.url);
    if (!retailer) continue;
    const key = normalizeRetailerKey(retailer);
    const next = { ...row, retailer };
    const bucket = groups.get(key);
    if (bucket) bucket.push(next);
    else groups.set(key, [next]);
  }

  return [...groups.values()]
    .map((bucket) => collapseGroup(bucket))
    .sort((a, b) => a.price - b.price || a.retailer.localeCompare(b.retailer));
}

export function formatRetailerPrice(price: number, priceHigh?: number): string {
  const low = formatPrice(price);
  if (priceHigh !== undefined && priceHigh - price >= 0.5) {
    return `${low}–${formatPrice(priceHigh)}`;
  }
  return low;
}

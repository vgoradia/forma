import { canonicalImageUrl } from "./image-proxy";
import { sanitizeLabel, sanitizeProductName } from "./product-label";
import {
  listingConflictsOnModel,
  listingIncludesWantedModels,
  textMentionsProduct,
  type ProductMatchInfo,
} from "./product-match";
import { retailerLabelFromSource } from "./retailer-rows";
import { isGenericSearchUrl, isProductDetailUrl, resolveRetailerDomain, resolveRetailerLink } from "./product-links";
import { recordTiming } from "./scan-timing";
import { coercePrice } from "./utils";

export interface SerperListing {
  url: string;
  price?: number;
  title: string;
  source: string;
  imageUrl?: string;
}

interface SerperShoppingItem {
  title?: string;
  source?: string;
  link?: string;
  price?: string;
  imageUrl?: string;
  thumbnail?: string;
  image?: string;
}

interface SerperImageItem {
  imageUrl?: string;
  image?: string;
  thumbnail?: string;
  title?: string;
}

interface SerperSearchResponse {
  knowledgeGraph?: { imageUrl?: string; image?: string };
  shopping?: SerperShoppingItem[];
  answerBox?: { imageUrl?: string; image?: string };
}


const COLOR_WORDS = [
  "black", "white", "green", "blue", "red", "navy", "grey", "gray", "beige",
  "brown", "pink", "purple", "yellow", "orange", "cream", "camel", "burgundy",
  "olive", "khaki", "charcoal", "ivory", "tan", "maroon", "teal",
];

/** One slow query should not hold the scan. Typical Serper responses return in 1–2s. */
export const SERPER_TIMEOUT_MS = 5_000;

const SERPER_SUCCESS_TTL_MS = 120_000;
const SERPER_FAILURE_TTL_MS = 10_000;
const SERPER_CACHE_LIMIT = 200;

type SerperOutcome<T> = {
  data: T | null;
  unavailable: boolean;
};

type SerperCacheEntry = {
  expires: number;
  promise: Promise<unknown>;
};

const serperCache = new Map<string, SerperCacheEntry>();

export function clearSerperCache(): void {
  serperCache.clear();
}

function serperCacheKey(endpoint: string, body: object): string {
  const record = body as Record<string, unknown>;
  return `${endpoint}|${String(record.q ?? "")}|${String(record.num ?? "")}`;
}

function rememberSerper<T>(key: string, promise: Promise<SerperOutcome<T>>): Promise<SerperOutcome<T>> {
  serperCache.set(key, { expires: Date.now() + SERPER_SUCCESS_TTL_MS, promise });
  if (serperCache.size > SERPER_CACHE_LIMIT) {
    const oldest = serperCache.keys().next().value;
    if (oldest) serperCache.delete(oldest);
  }
  void promise.then((value) => {
    const current = serperCache.get(key);
    if (current?.promise !== promise) return;
    current.expires = Date.now() + (value.data == null ? SERPER_FAILURE_TTL_MS : SERPER_SUCCESS_TTL_MS);
  });
  return promise;
}

function hardSearchFailure(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

async function cachedSerper<T>(endpoint: string, body: object, apiKey: string): Promise<SerperOutcome<T>> {
  const key = serperCacheKey(endpoint, body);
  const cached = serperCache.get(key);
  if (cached && cached.expires > Date.now()) {
    recordTiming({ stage: `serper.${endpoint}`, ms: 0, detail: "cache" });
    return cached.promise as Promise<SerperOutcome<T>>;
  }

  const query = String((body as { q?: unknown }).q ?? "").slice(0, 60);
  const started = performance.now();
  const promise: Promise<SerperOutcome<T>> = (async () => {
    try {
      const response = await fetch(`https://google.serper.dev/${endpoint}`, {
        method: "POST",
        headers: {
          "X-API-KEY": apiKey.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ gl: "us", hl: "en", num: 15, ...body }),
        signal: AbortSignal.timeout(SERPER_TIMEOUT_MS),
      });

      if (!response.ok) {
        console.error(`Serper ${endpoint} failed:`, response.status);
        return { data: null, unavailable: hardSearchFailure(response.status) };
      }

      return { data: (await response.json()) as T, unavailable: false };
    } catch (error) {
      console.error(`Serper ${endpoint} error:`, error instanceof Error ? error.name : "request failed");
      return { data: null, unavailable: true };
    }
  })();

  rememberSerper(key, promise);
  const value = await promise;
  recordTiming({
    stage: `serper.${endpoint}`,
    ms: Math.round(performance.now() - started),
    ok: value.data != null,
    detail: query,
  });
  return value;
}

async function serperPost<T>(endpoint: string, body: object, apiKey: string): Promise<T | null> {
  const outcome = await cachedSerper<T>(endpoint, body, apiKey);
  return outcome.data;
}

export function parseSerperPrice(priceStr?: string | number): number | undefined {
  return coercePrice(priceStr);
}

export function normalizeImageUrl(url?: string): string | undefined {
  if (!url?.trim()) return undefined;
  // Verdict pages are HTTPS. Upgrade http and protocol-relative URLs, and
  // unwrap Google imgurl values, before the URL is stored or rendered.
  const canonical = canonicalImageUrl(url);
  try {
    const parsed = new URL(canonical);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function getDomainForLabel(label: string): string | undefined {
  return resolveRetailerDomain(label);
}

export function buildSearchQuery(
  product: ProductMatchInfo,
  userQuery?: string
): string {
  if (userQuery?.trim()) return userQuery.trim();

  const colorPart = (product.colors ?? []).slice(0, 2).join(" ");
  return [sanitizeLabel(product.brand), colorPart, sanitizeProductName(product.name)].filter(Boolean).join(" ").trim();
}

export function scoreListingTitle(
  title: string,
  product: ProductMatchInfo,
  userQuery?: string
): number {
  const t = title.toLowerCase();
  let score = 0;

  const brand = sanitizeLabel(product.brand).toLowerCase();
  if (brand && t.includes(brand)) score += 25;

  const colors = product.colors ?? [];
  for (const color of colors) {
    const c = color.toLowerCase();
    if (c && t.includes(c)) score += 45;
  }

  for (const color of COLOR_WORDS) {
    const wanted = colors.some((pc) => pc.toLowerCase().includes(color));
    if (!wanted && t.includes(color)) score -= 40;
  }

  for (const word of product.name.toLowerCase().split(/\s+/)) {
    if ((word.length > 2 || /^\d+$/.test(word)) && t.includes(word)) score += /^\d+$/.test(word) ? 35 : 10;
  }

  if (userQuery) {
    for (const word of userQuery.toLowerCase().split(/\s+/)) {
      if ((word.length > 2 || /^\d+$/.test(word)) && t.includes(word)) score += /^\d+$/.test(word) ? 40 : 15;
    }
  }

  if (product.category && t.includes(product.category.toLowerCase())) score += 8;

  if (listingConflictsOnModel(title, product, userQuery)) score -= 80;
  else if (listingIncludesWantedModels(title, product, userQuery)) score += 20;

  return score;
}

export function extractItemImageUrl(item: SerperShoppingItem): string | undefined {
  return (
    normalizeImageUrl(item.imageUrl) ??
    normalizeImageUrl(item.image) ??
    normalizeImageUrl(item.thumbnail)
  );
}

function extractSerperImageItem(item: SerperImageItem): string | undefined {
  return (
    normalizeImageUrl(item.imageUrl) ??
    normalizeImageUrl(item.image) ??
    normalizeImageUrl(item.thumbnail)
  );
}

export function findFirstShoppingImage(items: SerperShoppingItem[]): string | undefined {
  for (const item of items) {
    const url = extractItemImageUrl(item);
    if (url) return url;
  }
  return undefined;
}

/** Prefer an image whose listing title matches the identified product. */
export function findBestShoppingImage(
  items: SerperShoppingItem[],
  product: ProductMatchInfo,
  userQuery?: string
): string | undefined {
  const ranked = items
    .map((item) => ({
      item,
      score: scoreListingTitle(item.title ?? "", product, userQuery),
      imageUrl: extractItemImageUrl(item),
    }))
    .filter((entry) => entry.imageUrl && entry.score >= 20)
    .filter((entry) => !listingConflictsOnModel(entry.item.title ?? "", product, userQuery))
    .sort((a, b) => b.score - a.score);

  if (ranked[0]?.imageUrl) return ranked[0].imageUrl;

  const fallback = items.find((item) => {
    const title = item.title ?? "";
    return extractItemImageUrl(item) && textMentionsProduct(title, product, userQuery);
  });
  return fallback ? extractItemImageUrl(fallback) : undefined;
}

export function mergeListingImage(
  primary: SerperListing,
  listings: SerperListing[],
  rawItems?: SerperShoppingItem[]
): SerperListing {
  if (primary.imageUrl) return primary;

  const fromListing = listings.find((l) => l.imageUrl)?.imageUrl;
  if (fromListing) return { ...primary, imageUrl: fromListing };

  const fromRaw = rawItems ? findFirstShoppingImage(rawItems) : undefined;
  if (fromRaw) return { ...primary, imageUrl: fromRaw };

  return primary;
}

function itemToListing(
  item: SerperShoppingItem,
  minScore: number,
  product: ProductMatchInfo,
  userQuery?: string,
  requirePrice = true
): SerperListing | null {
  const title = item.title ?? "";
  if (listingConflictsOnModel(title, product, userQuery)) return null;
  const score = scoreListingTitle(title, product, userQuery);
  if (score < minScore) return null;

  const price = parseSerperPrice(item.price);
  const url = resolveRetailerLink(item.link);
  if (!url) return null;
  if (requirePrice && !price) return null;

  return {
    url,
    price,
    title,
    source: retailerLabelFromSource(item.source, url, product.brand),
    imageUrl: extractItemImageUrl(item),
  };
}

function rawItemToListing(item: SerperShoppingItem, product: ProductMatchInfo): SerperListing | null {
  const url = resolveRetailerLink(item.link);
  if (!url) return null;

  return {
    url,
    price: parseSerperPrice(item.price),
    title: item.title ?? product.name,
    source: retailerLabelFromSource(item.source, url, product.brand),
    imageUrl: extractItemImageUrl(item),
  };
}

/** Best-effort direct product links from raw Serper shopping results. */
export function pickDirectShoppingListings(
  items: SerperShoppingItem[],
  product: ProductMatchInfo,
  userQuery?: string
): SerperListing[] {
  const sharedImage = findBestShoppingImage(items, product, userQuery);

  return items
    .map((item) => {
      const listing = rawItemToListing(item, product);
      if (!listing) return null;
      if (listingConflictsOnModel(listing.title, product, userQuery)) return null;
      if (isGenericSearchUrl(listing.url) && !isProductDetailUrl(listing.url)) return null;

      const score = scoreListingTitle(listing.title, product, userQuery);
      const pdpBoost = isProductDetailUrl(listing.url) ? 100 : 0;
      const withImage = listing.imageUrl
        ? listing
        : sharedImage
          ? { ...listing, imageUrl: sharedImage }
          : listing;
      return { listing: withImage, score: score + pdpBoost };
    })
    .filter((x): x is { listing: SerperListing; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.listing);
}

async function fetchShoppingItems(
  apiKey: string,
  query: string
): Promise<{ items: SerperShoppingItem[]; unavailable: boolean }> {
  const outcome = await cachedSerper<{ shopping?: SerperShoppingItem[] }>(
    "shopping",
    { q: query },
    apiKey
  );
  if (outcome.unavailable) return { items: [], unavailable: true };
  return { items: outcome.data?.shopping ?? [], unavailable: false };
}

function scoreAndSortListings(
  items: SerperShoppingItem[],
  product: ProductMatchInfo,
  retailer: string,
  userQuery?: string,
  requirePrice = true
): SerperListing[] {
  const domain = getDomainForLabel(sanitizeLabel(retailer)) ?? getDomainForLabel(sanitizeLabel(product.brand));
  const sharedImage = findBestShoppingImage(items, product, userQuery);
  const minScore = requirePrice ? 10 : 0;

  return items
    .map((item) => {
      const listing = itemToListing(item, minScore, product, userQuery, requirePrice);
      if (!listing) return null;
      const domainBoost = domain && listing.url.includes(domain) ? 20 : 0;
      const pdpBoost = isProductDetailUrl(listing.url) ? 80 : 0;
      const genericPenalty = isGenericSearchUrl(listing.url) ? -100 : 0;
      const score =
        scoreListingTitle(listing.title, product, userQuery) + domainBoost + pdpBoost + genericPenalty;
      const withImage =
        listing.imageUrl || sharedImage
          ? { ...listing, imageUrl: listing.imageUrl ?? sharedImage }
          : listing;
      return { listing: withImage, score };
    })
    .filter((x): x is { listing: SerperListing; score: number } => x !== null)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.listing);
}

export interface ShoppingLookupResult {
  query: string;
  items: SerperShoppingItem[];
  withPrice: SerperListing[];
  relaxed: SerperListing[];
  heroImage?: string;
  /** The shopping request itself failed (timeout, 429, or 5xx). Empty results are not a failure. */
  unavailable?: boolean;
}

export async function lookupProductListings(
  apiKey: string,
  product: ProductMatchInfo,
  retailer: string,
  userQuery?: string
): Promise<ShoppingLookupResult> {
  const query = buildSearchQuery(product, userQuery);
  const shopping = await fetchShoppingItems(apiKey, query);
  if (shopping.unavailable) {
    return { query, items: [], withPrice: [], relaxed: [], unavailable: true };
  }
  const items = shopping.items;
  const withPrice = scoreAndSortListings(items, product, retailer, userQuery, true);
  const relaxed = scoreAndSortListings(items, product, retailer, userQuery, false);
  return {
    query,
    items,
    withPrice,
    relaxed,
    heroImage: findBestShoppingImage(items, product, userQuery),
  };
}

export async function findVerifiedListings(
  apiKey: string,
  product: ProductMatchInfo,
  retailer: string,
  userQuery?: string
): Promise<SerperListing[]> {
  const { withPrice, items } = await lookupProductListings(apiKey, product, retailer, userQuery);
  if (withPrice[0]) {
    return withPrice.map((listing, i) =>
      i === 0 ? mergeListingImage(listing, withPrice, items) : listing
    );
  }
  return withPrice;
}

export async function findBestListing(
  apiKey: string,
  product: ProductMatchInfo,
  retailer: string,
  userQuery?: string
): Promise<SerperListing | null> {
  const { withPrice, relaxed, items, heroImage } = await lookupProductListings(
    apiKey,
    product,
    retailer,
    userQuery
  );

  if (withPrice[0]) return mergeListingImage(withPrice[0], withPrice, items);
  if (relaxed[0]) return mergeListingImage(relaxed[0], relaxed, items);

  if (heroImage) {
    return {
      url: "",
      title: product.name,
      source: product.brand,
      imageUrl: heroImage,
    };
  }

  return null;
}

interface SerperOrganicResult {
  title?: string;
  link?: string;
  snippet?: string;
}

function scoreOrganicProductLink(
  url: string,
  title: string,
  product: ProductMatchInfo,
  userQuery?: string
): number {
  let score = scoreListingTitle(title, product, userQuery);

  if (isProductDetailUrl(url)) score += 100;
  if (isGenericSearchUrl(url)) score -= 80;

  if (/\/t\/|\/dp\/|\/p\/|\/product\/|\/products\//i.test(url)) score += 40;
  if (/\/launch\/|\/w\/|\/search|\/sr\?|\/s\?k=|searchTerm=|browse\/search|\/plp\/|\/collection/i.test(url)) {
    score -= 40;
  }
  if (/nike\.com\/t\//i.test(url)) score += 50;
  if (/nike\.com\/w/i.test(url)) score -= 60;

  const brandKey = product.brand.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (brandKey && url.toLowerCase().includes(brandKey)) score += 15;
  return score;
}

function sourceFromUrl(url: string, fallback: string): string {
  return retailerLabelFromSource(undefined, url, fallback);
}

function rankOrganicListings(
  organic: SerperOrganicResult[] | undefined,
  product: ProductMatchInfo,
  userQuery?: string,
  preferredSource?: string
): { listing: SerperListing; score: number } | null {
  if (!organic?.length) return null;

  const preferredDomain = preferredSource ? getDomainForLabel(preferredSource) : undefined;

  const ranked = organic
    .map((result) => {
      const url = resolveRetailerLink(result.link);
      if (!url) return null;
      let score = scoreOrganicProductLink(url, result.title ?? product.name, product, userQuery);
      if (preferredDomain && url.includes(preferredDomain)) score += 40;
      return {
        listing: {
          url,
          title: result.title ?? product.name,
          source: sourceFromUrl(url, preferredSource ?? product.brand),
        },
        score,
      };
    })
    .filter((x): x is { listing: SerperListing; score: number } => x !== null)
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (!best || !isProductDetailUrl(best.listing.url)) return null;
  return best;
}

async function searchOrganicQueries(
  apiKey: string,
  queries: string[],
  product: ProductMatchInfo,
  userQuery?: string,
  preferredSource?: string
): Promise<SerperListing | null> {
  const unique = queries.filter((query, index, all) => query && all.indexOf(query) === index);
  if (unique.length === 0) return null;

  // Start every query now, but keep the old preference order: the first query
  // that yields a product page wins, and later queries are not awaited once it has.
  const found: Array<SerperListing | null> = unique.map(() => null);
  const done: boolean[] = unique.map(() => false);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (listing: SerperListing | null) => {
      if (settled) return;
      settled = true;
      resolve(listing);
    };

    const consider = () => {
      for (let index = 0; index < unique.length; index++) {
        if (!done[index]) return;
        if (found[index]) {
          finish(found[index]);
          return;
        }
      }
      finish(null);
    };

    unique.forEach((query, index) => {
      void serperPost<{ organic?: SerperOrganicResult[] }>("search", { q: query, num: 8 }, apiKey).then(
        (page) => {
          found[index] = rankOrganicListings(page?.organic, product, userQuery, preferredSource)?.listing ?? null;
          done[index] = true;
          consider();
        },
        () => {
          done[index] = true;
          consider();
        }
      );
    });
  });
}

export async function findProductLinkViaWebSearch(
  apiKey: string,
  product: ProductMatchInfo,
  userQuery?: string,
  preferredSource?: string
): Promise<SerperListing | null> {
  const queries = [
    buildSearchQuery(product, userQuery),
    `${product.brand} ${product.name}`.trim(),
  ];
  const domain = preferredSource ? getDomainForLabel(preferredSource) : undefined;
  if (domain) {
    queries.unshift(`${buildSearchQuery(product, userQuery)} site:${domain}`);
  }

  return searchOrganicQueries(apiKey, queries, product, userQuery, preferredSource);
}

export async function findRetailerLinkViaWebSearch(
  apiKey: string,
  retailer: string,
  product: ProductMatchInfo,
  listingTitle?: string,
  userQuery?: string
): Promise<SerperListing | null> {
  const domain = getDomainForLabel(retailer);
  if (!domain) {
    return null;
  }

  const baseQuery = listingTitle?.trim() || buildSearchQuery(product, userQuery);
  const queries = [`${baseQuery} site:${domain}`];

  if (domain === "nike.com") {
    queries.unshift(`${baseQuery} site:nike.com/t`);
    queries.push(`${sanitizeLabel(product.brand)} ${sanitizeProductName(product.name)} white site:nike.com/t`);
  }
  if (domain === "footlocker.com") {
    queries.push(`${baseQuery} site:footlocker.com/product`);
  }

  return searchOrganicQueries(apiKey, queries, product, userQuery, retailer);
}

export async function findImageViaWebSearch(
  apiKey: string,
  query: string
): Promise<string | undefined> {
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const data = await serperPost<SerperSearchResponse>("search", { q: trimmed }, apiKey);
  if (!data) return undefined;

  const kgImage =
    normalizeImageUrl(data.knowledgeGraph?.imageUrl) ??
    normalizeImageUrl(data.knowledgeGraph?.image);
  if (kgImage) return kgImage;

  const shoppingImage = findBestShoppingImage(
    data.shopping ?? [],
    { brand: "", name: trimmed, colors: [], category: "" },
    trimmed
  );
  if (shoppingImage) return shoppingImage;

  const answerImage =
    normalizeImageUrl(data.answerBox?.imageUrl) ?? normalizeImageUrl(data.answerBox?.image);
  if (answerImage) return answerImage;

  return undefined;
}

export async function findImageForQuery(
  apiKey: string,
  query: string
): Promise<string | undefined> {
  const trimmed = query.trim();
  if (!trimmed) return undefined;

  const imagesPromise = serperPost<{ images?: SerperImageItem[] }>("images", { q: trimmed, num: 8 }, apiKey);
  const shoppingPromise = fetchShoppingItems(apiKey, trimmed);

  const images = await imagesPromise;
  const productGuess = { brand: "", name: trimmed, colors: [], category: "" };
  for (const item of images?.images ?? []) {
    const url = extractSerperImageItem(item);
    if (!url) continue;
    const title = item.title ?? "";
    if (title && listingConflictsOnModel(title, productGuess, trimmed)) continue;
    if (title && !textMentionsProduct(title, productGuess, trimmed) && modelQueryNeedsTitle(trimmed)) {
      continue;
    }
    return url;
  }

  const shopping = await shoppingPromise;
  const shoppingImage = findBestShoppingImage(shopping.items, productGuess, trimmed);
  if (shoppingImage) return shoppingImage;

  return findImageViaWebSearch(apiKey, trimmed);
}

function modelQueryNeedsTitle(query: string): boolean {
  return /\d/.test(query);
}

export async function findProductImage(
  apiKey: string,
  product: ProductMatchInfo,
  userQuery?: string,
  retailer?: string
): Promise<string | undefined> {
  const query = buildSearchQuery(product, userQuery);
  const { heroImage, withPrice, relaxed, items } = await lookupProductListings(
    apiKey,
    product,
    retailer ?? product.brand,
    userQuery
  );

  if (heroImage) return heroImage;

  const listing = withPrice[0] ?? relaxed[0];
  if (listing?.imageUrl) return listing.imageUrl;

  const fromItems = findBestShoppingImage(items, product, userQuery);
  if (fromItems) return fromItems;

  const fromImages = await findImageForQuery(apiKey, query);
  if (fromImages) return fromImages;

  return findImageViaWebSearch(apiKey, query);
}

export function getSerperApiKey(): string | undefined {
  const raw = process.env.SERPER_API_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!raw || raw === "your-serper-key-here") return undefined;
  return raw;
}

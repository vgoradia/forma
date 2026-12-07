import type { AnalyzeInput } from "./types";
import { parseCompletedJson } from "./json-partial";
import { isProductDetailUrl } from "./product-links";
import {
  findBestListing,
  findImageForQuery,
  findProductLinkViaWebSearch,
  findRetailerLinkViaWebSearch,
  getSerperApiKey,
  lookupProductListings,
  type SerperListing,
  type ShoppingLookupResult,
} from "./serper";

export type EarlyEnrichment = {
  listings?: Promise<ShoppingLookupResult>;
  alternativeListings?: Array<Promise<SerperListing | null>>;
  outfitImages?: Promise<Array<string | undefined>>;
  wardrobeImages?: Promise<Array<string | undefined>>;
  /** In-flight product-page searches keyed by retailer label. */
  retailerLinks?: Map<string, Promise<SerperListing | null>>;
};

type ProductSeed = {
  brand: string;
  name: string;
  colors: string[];
  category: string;
};

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function readProduct(value: unknown): ProductSeed | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const brand = asString(record.brand);
  const name = asString(record.name);
  if (!brand && !name) return null;
  const colors = Array.isArray(record.colors) ? record.colors.map((color) => String(color)).slice(0, 4) : [];
  return {
    brand,
    name,
    colors,
    category: asString(record.category),
  };
}

function readNamedPairs(value: unknown, nameKey: string, secondKey: string): Array<{ name: string; second: string }> | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const pairs = value.slice(0, 3).map((item) => {
    if (!item || typeof item !== "object") return { name: "", second: "" };
    const record = item as Record<string, unknown>;
    return { name: asString(record[nameKey]), second: asString(record[secondKey]) };
  });
  if (!pairs.some((pair) => pair.name || pair.second)) return null;
  return pairs;
}

function userQuery(input: AnalyzeInput): string | undefined {
  if (input.type === "text") return input.query;
  if (input.type === "url") return input.url;
  return undefined;
}

/**
 * Watch a streaming model response and start Serper lookups as soon as each
 * shopping field closes, while the rest of the verdict is still generating.
 */
export function createEarlyEnrichment(input: AnalyzeInput): {
  state: EarlyEnrichment;
  push(buffer: string): void;
} {
  const state: EarlyEnrichment = {};
  const started = {
    product: false,
    alternatives: false,
    outfits: false,
    wardrobe: false,
    prices: false,
  };

  return {
    state,
    push(buffer: string) {
      const apiKey = getSerperApiKey();
      if (!apiKey) return;

      if (!started.product) {
        const product = readProduct(parseCompletedJson(buffer, "identifiedProduct"));
        if (product) {
          started.product = true;
          state.listings = lookupProductListings(apiKey, product, product.brand, userQuery(input));
        }
      }

      if (!started.alternatives) {
        const alternatives = readNamedPairs(parseCompletedJson(buffer, "alternatives"), "name", "brand");
        if (alternatives) {
          started.alternatives = true;
          const colors = readProduct(parseCompletedJson(buffer, "identifiedProduct"))?.colors ?? [];
          state.alternativeListings = alternatives.map(async (alt) => {
            const product = {
              brand: alt.second,
              name: alt.name,
              colors,
              category: "",
            };
            const query = `${alt.second} ${alt.name}`.trim();
            const listing = await findBestListing(apiKey, product, alt.second || alt.name, query);
            if (listing?.url && isProductDetailUrl(listing.url)) return listing;
            const resolved = await findRetailerLinkViaWebSearch(
              apiKey,
              alt.second || alt.name,
              product,
              listing?.title,
              query
            );
            const broadened =
              resolved && isProductDetailUrl(resolved.url)
                ? resolved
                : await findProductLinkViaWebSearch(apiKey, product, query, alt.second || alt.name);
            const chosen = broadened && isProductDetailUrl(broadened.url) ? broadened : resolved;
            if (chosen && isProductDetailUrl(chosen.url)) {
              return {
                ...chosen,
                price: chosen.price ?? listing?.price,
                imageUrl: chosen.imageUrl ?? listing?.imageUrl,
              };
            }
            return listing;
          });
        }
      }

      if (!started.prices) {
        const prices = parseCompletedJson(buffer, "prices");
        const product = readProduct(parseCompletedJson(buffer, "identifiedProduct"));
        if (Array.isArray(prices) && product) {
          started.prices = true;
          const labels: string[] = [];
          for (const row of prices.slice(0, 4)) {
            if (!row || typeof row !== "object") continue;
            const retailer = asString((row as Record<string, unknown>).retailer);
            if (retailer && !labels.some((label) => label.toLowerCase() === retailer.toLowerCase())) {
              labels.push(retailer);
            }
          }
          if (product.brand && !labels.some((label) => label.toLowerCase() === product.brand.toLowerCase())) {
            labels.push(product.brand);
          }
          const query = userQuery(input);
          const listings = state.listings;
          state.retailerLinks = new Map(
            labels.slice(0, 4).map((retailer) => [
              retailer.toLowerCase(),
              (async () => {
                const lookup = listings ? await listings : undefined;
                const needle = retailer.toLowerCase();
                const titled =
                  lookup?.withPrice.find((item) => item.source.toLowerCase().includes(needle)) ??
                  lookup?.relaxed.find((item) => item.source.toLowerCase().includes(needle));
                const listing = await findRetailerLinkViaWebSearch(
                  apiKey,
                  retailer,
                  product,
                  titled?.title,
                  query
                );
                if (listing && isProductDetailUrl(listing.url)) return listing;
                return (await findProductLinkViaWebSearch(apiKey, product, query, retailer)) ?? listing;
              })(),
            ])
          );
        }
      }

      if (!started.outfits) {
        const outfits = readNamedPairs(parseCompletedJson(buffer, "outfitSuggestions"), "name", "category");
        if (outfits) {
          started.outfits = true;
          state.outfitImages = Promise.all(
            outfits.map((outfit) => findImageForQuery(apiKey, outfit.name))
          );
        }
      }

      if (!started.wardrobe) {
        const matches = readNamedPairs(parseCompletedJson(buffer, "wardrobeMatches"), "item", "note");
        if (matches) {
          started.wardrobe = true;
          state.wardrobeImages = Promise.all(
            matches.map((match) => findImageForQuery(apiKey, match.name))
          );
        }
      }
    },
  };
}

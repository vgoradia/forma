import type { AnalyzeInput } from "./types";
import { parseCompletedJson } from "./json-partial";
import {
  findBestListing,
  findImageForQuery,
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
          state.alternativeListings = alternatives.map((alt) =>
            findBestListing(
              apiKey,
              {
                brand: alt.second,
                name: alt.name,
                colors,
                category: "",
              },
              alt.second || alt.name,
              `${alt.second} ${alt.name}`.trim()
            )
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

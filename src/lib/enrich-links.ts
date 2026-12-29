import type { AnalyzeInput, ProductAnalysis, RetailerPrice } from "./types";
import { stripDuplicateBrand } from "./utils";
import {
  buildAlternativeUrl,
  buildProductSearchUrl,
  buildSecondhandUrl,
  finalizeAlternativeUrl,
  finalizeRetailerUrl,
  isGenericSearchUrl,
  isProductDetailUrl,
} from "./product-links";
import {
  findBestListing,
  findImageForQuery,
  findProductLinkViaWebSearch,
  findRetailerLinkViaWebSearch,
  getSerperApiKey,
  lookupProductListings,
  mergeListingImage,
  normalizeImageUrl,
  pickDirectShoppingListings,
  type SerperListing,
  type ShoppingLookupResult,
} from "./serper";
import { RETAILER_DOMAINS } from "./product-links";
import { resolveProductImageUrl, resolveQueryImageUrl } from "./resolve-image";
import { coercePrice } from "./utils";
import { safeAsync, withTimeout } from "./resilience";
import { isPlaceholderLabel } from "./product-label";
import { resolveRetailerLabel } from "./retailer-rows";
import { normalizePriceTrend, syncEstimateFlag } from "./price-estimates";
import type { EarlyEnrichment } from "./early-enrich";
import { timeStage } from "./scan-timing";
import { listingConflictsOnModel } from "./product-match";

// Leave room under the 60s route limit so a slow model still returns a baseline verdict.
const ENRICH_TIMEOUT_MS = 32_000;

function getUserQuery(input?: AnalyzeInput): string | undefined {
  if (!input) return undefined;
  if (input.type === "text") return input.query;
  if (input.type === "url") return input.url;
  return undefined;
}

function validPrice(value: unknown): number | undefined {
  return coercePrice(value);
}

function sanitizeRetailerPrice(price: RetailerPrice, fallback?: RetailerPrice): RetailerPrice {
  const parsed = validPrice(price.price) ?? validPrice(fallback?.price);
  return {
    ...price,
    price: parsed ?? 0,
    priceVerified: parsed !== undefined && price.priceVerified === true,
    imageUrl: normalizeImageUrl(price.imageUrl) ?? normalizeImageUrl(fallback?.imageUrl),
  };
}

async function resolveToProductUrl(
  apiKey: string,
  retailer: string,
  product: ProductAnalysis["identifiedProduct"] | { brand: string; name: string; colors: string[]; category: string },
  userQuery: string | undefined,
  current: RetailerPrice,
  retailerLinks?: Map<string, Promise<SerperListing | null>>
): Promise<RetailerPrice> {
  if (isProductDetailUrl(current.url)) return current;

  const listingTitle = current.listingTitle;
  const retailersToTry = [retailer, product.brand].filter(
    (label, index, arr) => label && arr.indexOf(label) === index
  );

  let sawPrefetch = false;
  for (const label of retailersToTry) {
    const pending = retailerLinks?.get(label.toLowerCase());
    if (!pending) continue;
    sawPrefetch = true;
    const listing = await pending;
    if (listing && isProductDetailUrl(listing.url)) {
      const listingPrice = validPrice(listing.price);
      return {
        ...current,
        url: listing.url,
        retailer: storeName(listing.source, listing.url, label),
        listingTitle: listing.title ?? listingTitle,
        price: listingPrice ?? current.price,
        priceVerified: listingPrice !== undefined ? true : current.priceVerified,
        imageUrl: listing.imageUrl ?? current.imageUrl,
      };
    }
  }
  // The stream already ran the site search and the broader fallback.
  if (sawPrefetch) return current;

  const retailerHits = await Promise.all(
    retailersToTry.map((label) =>
      findRetailerLinkViaWebSearch(apiKey, label, product, listingTitle, userQuery)
    )
  );
  for (let index = 0; index < retailerHits.length; index++) {
    const listing = retailerHits[index];
    const label = retailersToTry[index];
    if (listing && label && isProductDetailUrl(listing.url)) {
      const listingPrice = validPrice(listing.price);
      return {
        ...current,
        url: listing.url,
        retailer: storeName(listing.source, listing.url, label),
        listingTitle: listing.title ?? listingTitle,
        price: listingPrice ?? current.price,
        priceVerified: listingPrice !== undefined ? true : current.priceVerified,
        imageUrl: listing.imageUrl ?? current.imageUrl,
      };
    }
  }

  const fallback = await findProductLinkViaWebSearch(apiKey, product, userQuery, retailer);
  if (fallback && isProductDetailUrl(fallback.url)) {
    const listingPrice = validPrice(fallback.price);
    return {
      ...current,
      url: fallback.url,
      retailer: storeName(fallback.source, fallback.url, current.retailer),
      listingTitle: fallback.title ?? listingTitle,
      price: listingPrice ?? current.price,
      priceVerified: listingPrice !== undefined ? true : current.priceVerified,
      imageUrl: fallback.imageUrl ?? current.imageUrl,
    };
  }

  return current;
}

/** Listing source when it is a real store, otherwise the name on the product URL. */
function storeName(source: string | undefined, url: string | undefined, fallback?: string): string {
  return resolveRetailerLabel(source, url) || resolveRetailerLabel(fallback, url);
}

function retailerDomain(label: string): string | undefined {
  const key = label.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const [retailer, domain] of Object.entries(RETAILER_DOMAINS)) {
    const rk = retailer.replace(/[^a-z0-9]/g, "");
    if (key.includes(rk) || rk.includes(key)) return domain;
  }
  return undefined;
}

function matchListingForRetailer(
  listings: ReturnType<typeof pickDirectShoppingListings>,
  retailer: string
) {
  const domain = retailerDomain(retailer);
  return (
    listings.find((listing) => {
      const source = listing.source.toLowerCase();
      const label = retailer.toLowerCase();
      return source.includes(label) || label.includes(source);
    }) ??
    (domain ? listings.find((listing) => listing.url.includes(domain)) : undefined)
  );
}

function applyDirectShoppingLinks(
  lookup: ShoppingLookupResult,
  product: ProductAnalysis["identifiedProduct"],
  userQuery: string | undefined,
  lowestPrice: RetailerPrice,
  prices: RetailerPrice[]
): { lowestPrice: RetailerPrice; prices: RetailerPrice[]; matchedListingTitle?: string } {
  const directListings = pickDirectShoppingListings(lookup.items, product, userQuery);
  if (directListings.length === 0) {
    return { lowestPrice, prices };
  }

  const best = mergeListingImage(
    directListings.find((listing) => isProductDetailUrl(listing.url)) ?? directListings[0],
    directListings,
    lookup.items
  );
  const bestPrice = validPrice(best.price);

  const nextLowest: RetailerPrice = {
    ...lowestPrice,
    url: isProductDetailUrl(best.url) ? best.url : lowestPrice.url,
    retailer: storeName(best.source, best.url, lowestPrice.retailer),
    price: bestPrice ?? lowestPrice.price,
    priceVerified: bestPrice !== undefined ? true : lowestPrice.priceVerified,
    listingTitle: best.title,
    imageUrl: best.imageUrl ?? lowestPrice.imageUrl,
  };

  const nextPrices = prices.map((priceRow) => {
    if (!isGenericSearchUrl(priceRow.url)) return priceRow;

    const shoppingMatch = lookup.items.find((item) => {
      const source = (item.source ?? "").toLowerCase();
      const label = priceRow.retailer.toLowerCase();
      return source.includes(label) || label.includes(source);
    });

    const match =
      matchListingForRetailer(directListings, priceRow.retailer) ??
      (priceRow.retailer === lowestPrice.retailer ? best : undefined);

    if (!match) return priceRow;

    const matchedPrice = validPrice(match.price);
    const nextUrl = isProductDetailUrl(match.url) ? match.url : priceRow.url;
    return {
      ...priceRow,
      url: nextUrl,
      price: matchedPrice ?? priceRow.price,
      priceVerified: matchedPrice !== undefined,
      listingTitle: match.title ?? shoppingMatch?.title,
      imageUrl: match.imageUrl ?? priceRow.imageUrl,
    };
  });

  return {
    lowestPrice: nextLowest,
    prices: nextPrices,
    matchedListingTitle: best.title,
  };
}

async function applyWebSearchLinks(
  apiKey: string,
  _lookup: ShoppingLookupResult,
  product: ProductAnalysis["identifiedProduct"],
  userQuery: string | undefined,
  lowestPrice: RetailerPrice,
  prices: RetailerPrice[],
  retailerLinks?: Map<string, Promise<SerperListing | null>>
): Promise<{ lowestPrice: RetailerPrice; prices: RetailerPrice[]; matchedListingTitle?: string }> {
  const [nextLowest, nextPrices] = await Promise.all([
    resolveToProductUrl(apiKey, lowestPrice.retailer, product, userQuery, lowestPrice, retailerLinks),
    Promise.all(
      prices.map(async (priceRow, index) => {
        if (isProductDetailUrl(priceRow.url)) return priceRow;
        if (index >= 3) return priceRow;
        return resolveToProductUrl(apiKey, priceRow.retailer, product, userQuery, priceRow, retailerLinks);
      })
    ),
  ]);

  return {
    lowestPrice: nextLowest,
    prices: nextPrices,
    matchedListingTitle: nextLowest.listingTitle,
  };
}


function applyProductImage(
  analysis: ProductAnalysis,
  productImage: string | undefined,
  alternatives: ProductAnalysis["alternatives"],
  outfitSuggestions: ProductAnalysis["outfitSuggestions"],
  wardrobeMatches: ProductAnalysis["wardrobeMatches"]
): ProductAnalysis {
  return {
    ...analysis,
    identifiedProduct: {
      ...analysis.identifiedProduct,
      imageUrl: productImage,
    },
    lowestPrice: {
      ...analysis.lowestPrice,
      imageUrl: analysis.lowestPrice.imageUrl ?? productImage,
    },
    prices: analysis.prices.map((price) => ({
      ...price,
      imageUrl: price.imageUrl ?? productImage,
    })),
    alternatives,
    outfitSuggestions,
    wardrobeMatches,
  };
}

function applyBaselineEnrichment(analysis: ProductAnalysis): ProductAnalysis {
  const product = analysis.identifiedProduct;
  const brand = product.brand;
  const name = stripDuplicateBrand(brand, product.name);

  const priceTrend = normalizePriceTrend(analysis.priceTrend);

  return {
    ...analysis,
    lowestPrice: syncEstimateFlag({
      ...analysis.lowestPrice,
      url: finalizeRetailerUrl(
        analysis.lowestPrice.url,
        analysis.lowestPrice.retailer,
        brand,
        name
      ),
    }),
    prices: (analysis.prices ?? []).map((priceRow) =>
      syncEstimateFlag({
        ...priceRow,
        url: finalizeRetailerUrl(priceRow.url, priceRow.retailer, brand, name),
      })
    ),
    alternatives: (analysis.alternatives ?? []).map((alt) =>
      syncEstimateFlag({
        ...alt,
        url: finalizeAlternativeUrl(alt.url, alt.brand, alt.name),
      })
    ),
    secondhand: {
      available: analysis.secondhand?.available ?? false,
      platforms: (analysis.secondhand?.platforms ?? []).map((platform) => ({
        ...platform,
        url: buildSecondhandUrl(platform.name, brand, name),
        estimated: true,
      })),
    },
    priceHistory: (analysis.priceHistory ?? []).map((point) => ({
      ...point,
      estimated: true,
    })),
    ...(priceTrend ? { priceTrend } : {}),
    salePrediction: {
      likelihood: analysis.salePrediction?.likelihood ?? "low",
      predictedDrop:
        analysis.salePrediction?.predictedDrop && !isPlaceholderLabel(analysis.salePrediction.predictedDrop)
          ? analysis.salePrediction.predictedDrop
          : "unclear",
      estimatedSalePrice: analysis.salePrediction?.estimatedSalePrice ?? 0,
      reasoning: analysis.salePrediction?.reasoning ?? "",
      estimated: true,
    },
  };
}

type LinkedRetailerPrices = {
  lowestPrice: RetailerPrice;
  prices: RetailerPrice[];
  matchedListingTitle?: string;
  pricesVerified: boolean;
  heroImageFromListing?: string;
  livePricesUnavailable?: boolean;
};

async function linkRetailerPrices(
  analysis: ProductAnalysis,
  input: AnalyzeInput | undefined,
  serperKey: string | undefined,
  listingsPromise?: Promise<ShoppingLookupResult>,
  retailerLinks?: Map<string, Promise<SerperListing | null>>
): Promise<LinkedRetailerPrices> {
  const product = analysis.identifiedProduct;
  const userQuery = getUserQuery(input);
  const retailer = analysis.lowestPrice?.retailer ?? product.brand;

  const aiLowest = sanitizeRetailerPrice(analysis.lowestPrice);
  let lowestPrice = { ...aiLowest };
  let prices = analysis.prices.map((p) => sanitizeRetailerPrice(p));
  let matchedListingTitle: string | undefined;
  let pricesVerified = false;
  let heroImageFromListing: string | undefined;
  let livePricesUnavailable = false;

  if (serperKey) {
    const lookup = await (listingsPromise ?? lookupProductListings(serperKey, product, retailer, userQuery));
    if (lookup.unavailable) {
      livePricesUnavailable = true;
    }
    const validListings = lookup.unavailable
      ? []
      : lookup.withPrice.filter((l) => validPrice(l.price) !== undefined);

    if (!lookup.unavailable && validListings.length > 0) {
      const pdpListing = validListings.find((listing) => isProductDetailUrl(listing.url));
      const best = mergeListingImage(pdpListing ?? validListings[0], validListings, lookup.items);
      const bestPrice = validPrice(best.price)!;
      heroImageFromListing = best.imageUrl;

      lowestPrice = {
        retailer: storeName(best.source, best.url, retailer),
        price: bestPrice,
        url: isProductDetailUrl(best.url) ? best.url : lowestPrice.url,
        inStock: true,
        priceVerified: true,
        listingTitle: best.title,
        imageUrl: best.imageUrl,
      };
      matchedListingTitle = best.title;

      prices = validListings.slice(0, 5).map((listing, i) => {
        const merged =
          i === 0 ? best : mergeListingImage(listing, validListings, lookup.items);
        return {
          retailer: storeName(merged.source, merged.url, product.brand),
          price: validPrice(merged.price)!,
          url: isProductDetailUrl(merged.url) ? merged.url : buildProductSearchUrl(merged.source, product.brand, product.name),
          inStock: true,
          priceVerified: true,
          listingTitle: merged.title,
          imageUrl: merged.imageUrl ?? best.imageUrl,
        };
      });

      pricesVerified = true;
    } else if (!lookup.unavailable) {
      const fallbackListing = lookup.relaxed[0];
      const fallback =
        fallbackListing ??
        (lookup.heroImage
          ? {
              url: "",
              title: product.name,
              source: product.brand,
              imageUrl: lookup.heroImage,
            }
          : null);
      const fallbackPrice = validPrice(fallback?.price);

      if (fallback) {
        const merged = mergeListingImage(
          fallbackListing ?? fallback,
          fallbackListing ? lookup.relaxed : [fallback],
          lookup.items
        );
        heroImageFromListing = merged.imageUrl;
        lowestPrice = {
          ...lowestPrice,
          url:
            merged.url && isProductDetailUrl(merged.url)
              ? merged.url
              : finalizeRetailerUrl(lowestPrice.url, lowestPrice.retailer, product.brand, product.name),
          price: fallbackPrice ?? lowestPrice.price,
          priceVerified: fallbackPrice !== undefined,
          listingTitle: merged.title,
          retailer: storeName(merged.source, merged.url, lowestPrice.retailer),
          imageUrl: merged.imageUrl,
        };
        matchedListingTitle = merged.title;
        pricesVerified = fallbackPrice !== undefined;
      }
    }

    const linked = applyDirectShoppingLinks(lookup, product, userQuery, lowestPrice, prices);
    lowestPrice = linked.lowestPrice;
    prices = linked.prices;
    matchedListingTitle = linked.matchedListingTitle ?? matchedListingTitle;

    if (
      !lookup.unavailable &&
      (isGenericSearchUrl(lowestPrice.url) || !isProductDetailUrl(lowestPrice.url) || prices.some((p) => !isProductDetailUrl(p.url)))
    ) {
      const webLinked = await applyWebSearchLinks(
        serperKey,
        lookup,
        product,
        userQuery,
        lowestPrice,
        prices,
        retailerLinks
      );
      lowestPrice = webLinked.lowestPrice;
      prices = webLinked.prices;
      matchedListingTitle = webLinked.matchedListingTitle ?? matchedListingTitle;
    }

    if (validPrice(lowestPrice.price) && !isGenericSearchUrl(lowestPrice.url)) {
      pricesVerified = pricesVerified || lowestPrice.priceVerified === true;
    }
  }

  lowestPrice.url = finalizeRetailerUrl(
    lowestPrice.url,
    lowestPrice.retailer,
    product.brand,
    product.name
  );

  prices = prices.map((priceRow) => ({
    ...priceRow,
    url: finalizeRetailerUrl(priceRow.url, priceRow.retailer, product.brand, product.name),
  }));

  if (!validPrice(lowestPrice.price)) {
    lowestPrice = {
      ...lowestPrice,
      price: validPrice(aiLowest.price) ?? validPrice(product.estimatedRetailPrice) ?? 0,
      priceVerified: false,
    };
    pricesVerified = false;
  }

  return { lowestPrice, prices, matchedListingTitle, pricesVerified, heroImageFromListing, livePricesUnavailable };
}

async function enrichAlternativeLinks(
  analysis: ProductAnalysis,
  serperKey: string | undefined,
  prefetched?: EarlyEnrichment["alternativeListings"]
): Promise<ProductAnalysis["alternatives"]> {
  const product = analysis.identifiedProduct;

  return Promise.all(
    analysis.alternatives.map(async (alt, index) =>
      safeAsync(
        async () => {
          const aiPrice = validPrice(alt.price);
          let url = buildAlternativeUrl(alt.brand, alt.name);
          let price = aiPrice ?? 0;
          let priceVerified = false;
          let imageUrl = normalizeImageUrl(alt.imageUrl);

          if (serperKey && index < 3) {
            const listing = prefetched?.[index]
              ? await prefetched[index]
              : await findBestListing(
                  serperKey,
                  { brand: alt.brand, name: alt.name, colors: [], category: product.category },
                  alt.brand,
                  `${alt.brand} ${alt.name}`
                );
            const listingPrice = validPrice(listing?.price);
            if (listing?.url && isProductDetailUrl(listing.url)) {
              url = listing.url;
              if (listingPrice) {
                price = listingPrice;
                priceVerified = true;
              }
              imageUrl = listing.imageUrl ?? imageUrl;
            } else if (listing) {
              if (listingPrice) {
                price = listingPrice;
                priceVerified = true;
              }
              imageUrl = listing.imageUrl ?? imageUrl;
            }
          }

          if (serperKey && index < 3 && (isGenericSearchUrl(url) || !isProductDetailUrl(url))) {
            const resolved = await resolveToProductUrl(
              serperKey,
              alt.brand,
              { brand: alt.brand, name: alt.name, colors: [], category: product.category },
              `${alt.brand} ${alt.name}`,
              { retailer: alt.brand, price, url, inStock: true, priceVerified }
            );
            if (isProductDetailUrl(resolved.url)) {
              url = resolved.url;
            }
            imageUrl = imageUrl ?? resolved.imageUrl;
          }

          url = finalizeAlternativeUrl(url, alt.brand, alt.name);

          if (!imageUrl && serperKey && index < 3) {
            imageUrl =
              (await findImageForQuery(serperKey, `${alt.brand} ${alt.name}`)) ??
              (await resolveQueryImageUrl(`${alt.brand} ${alt.name}`));
          }

          if (!imageUrl && index < 3) {
            imageUrl = await resolveQueryImageUrl(`${alt.brand} ${alt.name}`);
          }

          return { ...alt, url, price, priceVerified, imageUrl: imageUrl || undefined };
        },
        {
          ...alt,
          url: finalizeAlternativeUrl(alt.url, alt.brand, alt.name),
          price: validPrice(alt.price) ?? 0,
          priceVerified: false,
          imageUrl: alt.imageUrl || undefined,
        },
        `Alternative enrichment (${alt.brand})`
      )
    )
  );

}

async function mapWithImages<T extends { imageUrl?: string }>(
  items: T[],
  prefetched: Promise<Array<string | undefined>> | undefined,
  queryFor: (item: T) => string,
  serperKey: string | undefined
): Promise<T[]> {
  const urls = prefetched ? await prefetched : undefined;
  const next = [...items];
  await Promise.all(
    next.slice(0, 3).map(async (item, index) => {
      const existing = normalizeImageUrl(item.imageUrl);
      if (existing) {
        next[index] = { ...item, imageUrl: existing };
        return;
      }
      const query = queryFor(item);
      let imageUrl = urls ? normalizeImageUrl(urls[index]) : undefined;
      if (!imageUrl && !urls && serperKey) {
        imageUrl = await findImageForQuery(serperKey, query);
      }
      if (!imageUrl) {
        imageUrl = await resolveQueryImageUrl(query);
      }
      next[index] = { ...item, imageUrl };
    })
  );
  return next;
}

async function enrichAnalysisLinksInternal(
  analysis: ProductAnalysis,
  input?: AnalyzeInput,
  prefetch?: EarlyEnrichment
): Promise<ProductAnalysis> {
  const product = analysis.identifiedProduct;
  const serperKey = getSerperApiKey();
  const userQuery = getUserQuery(input);
  const retailer = analysis.lowestPrice?.retailer ?? product.brand;
  const listingsPromise =
    serperKey
      ? (prefetch?.listings ??
        lookupProductListings(
          serperKey,
          {
            brand: product.brand,
            name: product.name,
            colors: product.colors,
            category: product.category,
          },
          retailer,
          userQuery
        ))
      : undefined;

  const [linked, alternatives, outfitSuggestions, wardrobeMatches] = await Promise.all([
    timeStage("enrich.prices", () =>
      linkRetailerPrices(analysis, input, serperKey, listingsPromise, prefetch?.retailerLinks)
    ),
    timeStage("enrich.alternatives", () =>
      enrichAlternativeLinks(analysis, serperKey, prefetch?.alternativeListings)
    ),
    timeStage("enrich.outfitImages", () =>
      mapWithImages(
        analysis.outfitSuggestions,
        prefetch?.outfitImages,
        (outfit) => outfit.name,
        serperKey
      )
    ),
    timeStage("enrich.wardrobeImages", () =>
      mapWithImages(
        analysis.wardrobeMatches,
        prefetch?.wardrobeImages,
        (match) => match.item,
        serperKey
      )
    ),
  ]);

  const platforms = analysis.secondhand.platforms.map((platform) => ({
    ...platform,
    price: validPrice(platform.price) ?? 0,
    url: buildSecondhandUrl(platform.name, product.brand, product.name),
  }));

  const verifiedRetailPrice = validPrice(linked.lowestPrice.price);

  const enriched: ProductAnalysis = {
    ...analysis,
    identifiedProduct: {
      ...product,
      estimatedRetailPrice: verifiedRetailPrice ?? validPrice(product.estimatedRetailPrice) ?? 0,
    },
    prices: linked.pricesVerified
      ? linked.prices
      : linked.prices.map((price) => ({ ...price, priceVerified: false })),
    lowestPrice: linked.lowestPrice,
    alternatives,
    secondhand: { ...analysis.secondhand, platforms },
    matchedListingTitle: linked.matchedListingTitle,
    pricesVerified: linked.pricesVerified,
    livePricesUnavailable: linked.livePricesUnavailable === true,
  };

  const listingTitle = linked.matchedListingTitle ?? "";
  const listingConflicts =
    listingTitle.length > 0 &&
    listingConflictsOnModel(listingTitle, product, userQuery);

  let productImage = listingConflicts
    ? undefined
    : normalizeImageUrl(linked.heroImageFromListing) ?? normalizeImageUrl(product.imageUrl);

  if (!productImage && listingsPromise && !listingConflicts) {
    const lookup = await listingsPromise;
    productImage =
      lookup.heroImage ??
      normalizeImageUrl(lookup.withPrice[0]?.imageUrl) ??
      normalizeImageUrl(lookup.relaxed[0]?.imageUrl);
  }

  if (!productImage) {
    productImage = await resolveProductImageUrl(
      {
        brand: product.brand,
        name: product.name,
        colors: product.colors,
        category: product.category,
        retailer: enriched.lowestPrice.retailer,
        query: userQuery,
      },
      input
    );
  }

  return applyProductImage(enriched, productImage, alternatives, outfitSuggestions, wardrobeMatches);
}

export async function enrichAnalysisLinks(
  analysis: ProductAnalysis,
  input?: AnalyzeInput,
  prefetch?: EarlyEnrichment
): Promise<ProductAnalysis> {
  try {
    const enriched = await withTimeout(
      enrichAnalysisLinksInternal(analysis, input, prefetch),
      ENRICH_TIMEOUT_MS,
      "Analysis enrichment"
    );
    return applyBaselineEnrichment(enriched);
  } catch (error) {
    console.error(
      "Link enrichment failed, returning baseline analysis:",
      error instanceof Error ? error.name : "error"
    );
    return applyBaselineEnrichment(analysis);
  }
}

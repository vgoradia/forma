import type { ProductAnalysis } from "./types";
import {
  finalizeAlternativeUrl,
  finalizeRetailerUrl,
  resolveSecondhandUrl,
} from "./product-links";
import { refineAlternatives } from "./alternatives";
import { isPlaceholderLabel, sanitizeLabel, sanitizeProductName, stripPlaceholderMentions } from "./product-label";
import { alignVerdictCopy, normalizePriceTrend, syncEstimateFlag } from "./price-estimates";
import { collapseRetailerPrices, resolveRetailerLabel, retailerLabelFromSource } from "./retailer-rows";
import { stripDuplicateBrand } from "./utils";
import { isScanIntent, normalizeRecommendation, resolveAnalysisIntent } from "./scan-intent";

function hasObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isValidProductAnalysis(value: unknown): value is ProductAnalysis {
  if (!hasObject(value)) return false;

  const product = value.identifiedProduct;
  const lowest = value.lowestPrice;
  const verdict = value.verdict;

  return (
    typeof value.id === "string" &&
    hasObject(product) &&
    typeof product.name === "string" &&
    typeof product.brand === "string" &&
    hasObject(lowest) &&
    typeof lowest.retailer === "string" &&
    hasObject(verdict) &&
    Array.isArray(value.prices) &&
    Array.isArray(value.alternatives)
  );
}

export function isValidStoredScan(value: unknown): value is {
  id: string;
  savedAt: string;
  label: string;
  source: string;
  analysis: ProductAnalysis;
  imagePreview?: string;
} {
  if (!hasObject(value)) return false;

  return (
    typeof value.id === "string" &&
    typeof value.savedAt === "string" &&
    typeof value.label === "string" &&
    typeof value.source === "string" &&
    isValidProductAnalysis(value.analysis)
  );
}

export function sanitizeProductAnalysis(analysis: ProductAnalysis): ProductAnalysis {
  const brand = sanitizeLabel(analysis.identifiedProduct.brand);
  const name = stripDuplicateBrand(brand, sanitizeProductName(analysis.identifiedProduct.name));

  const lowestRetailer = resolveRetailerLabel(analysis.lowestPrice?.retailer, analysis.lowestPrice?.url);
  const lowestPrice = analysis.lowestPrice
    ? syncEstimateFlag({
        ...analysis.lowestPrice,
        retailer: lowestRetailer,
        url: finalizeRetailerUrl(analysis.lowestPrice.url, lowestRetailer, brand, name),
      })
    : analysis.lowestPrice;

  const priceTrend = normalizePriceTrend(analysis.priceTrend);
  const prediction = analysis.salePrediction;

  const prices = collapseRetailerPrices(
    (Array.isArray(analysis.prices) ? analysis.prices : []).flatMap((price) => {
      const retailer = resolveRetailerLabel(price.retailer, price.url);
      if (!retailer) return [];
      return [
        syncEstimateFlag({
          ...price,
          retailer,
          url: finalizeRetailerUrl(price.url, retailer, brand, name),
        }),
      ];
    })
  );

  const alternatives = Array.isArray(analysis.alternatives)
    ? analysis.alternatives.map((alt) => {
        const altBrand = sanitizeLabel(alt.brand);
        const altName = stripDuplicateBrand(altBrand, sanitizeProductName(alt.name));
        return syncEstimateFlag({
          ...alt,
          brand: altBrand,
          name: altName,
          url: finalizeAlternativeUrl(alt.url, altBrand, altName),
          imageUrl: alt.imageUrl?.trim() || undefined,
        });
      })
    : [];

  const secondhandPlatforms = (analysis.secondhand?.platforms ?? []).flatMap((platform) => {
    const platformName = retailerLabelFromSource(platform.name, platform.url, platform.name);
    if (!platformName) return [];
    return [
      {
        ...platform,
        name: platformName,
        url: resolveSecondhandUrl(platform.url, platformName, brand, name),
        estimated: true,
      },
    ];
  });

  const orderedAlternatives = refineAlternatives(
    alternatives,
    { brand, name },
    lowestPrice?.price ?? 0
  );
  const shownPrices = [
    lowestPrice?.price ?? 0,
    ...prices.flatMap((price) =>
      price.priceHigh && price.priceHigh > price.price ? [price.price, price.priceHigh] : [price.price]
    ),
  ];
  const verdict = alignVerdictCopy(analysis.verdict?.headline ?? "", analysis.verdict?.reasoning ?? "", {
    displayed: lowestPrice?.price ?? 0,
    shown: shownPrices,
    preserve: [
      ...orderedAlternatives.map((alt) => alt.price),
      ...secondhandPlatforms.map((platform) => platform.price),
      prediction?.estimatedSalePrice ?? 0,
    ],
  });

  const intent = isScanIntent(analysis.intent)
    ? analysis.intent
    : resolveAnalysisIntent(analysis);
  const recommendation = normalizeRecommendation(analysis.verdict?.recommendation, intent);

  return {
    ...analysis,
    intent,
    identifiedProduct: {
      ...analysis.identifiedProduct,
      brand,
      name,
      description: stripPlaceholderMentions(analysis.identifiedProduct.description ?? ""),
      colors: Array.isArray(analysis.identifiedProduct.colors) ? analysis.identifiedProduct.colors : [],
      materials: Array.isArray(analysis.identifiedProduct.materials) ? analysis.identifiedProduct.materials : [],
      style: Array.isArray(analysis.identifiedProduct.style) ? analysis.identifiedProduct.style : [],
      confidence: typeof analysis.identifiedProduct.confidence === "number" ? analysis.identifiedProduct.confidence : 0,
    },
    verdict: {
      ...analysis.verdict,
      recommendation,
      headline: stripPlaceholderMentions(verdict.headline),
      reasoning: stripPlaceholderMentions(verdict.reasoning),
    },
    lowestPrice,
    prices,
    alternatives: orderedAlternatives,
    secondhand: {
      available: analysis.secondhand?.available ?? false,
      platforms: secondhandPlatforms,
    },
    wardrobeMatches: Array.isArray(analysis.wardrobeMatches) ? analysis.wardrobeMatches : [],
    outfitSuggestions: Array.isArray(analysis.outfitSuggestions) ? analysis.outfitSuggestions : [],
    priceHistory: Array.isArray(analysis.priceHistory)
      ? analysis.priceHistory.map((point) => ({
          date: point.date,
          price: point.price,
          estimated: true,
        }))
      : [],
    ...(priceTrend ? { priceTrend } : {}),
    salePrediction: {
      likelihood: prediction?.likelihood ?? "low",
      predictedDrop:
        prediction?.predictedDrop && !isPlaceholderLabel(prediction.predictedDrop)
          ? prediction.predictedDrop
          : "unclear",
      estimatedSalePrice: prediction?.estimatedSalePrice ?? analysis.lowestPrice?.price ?? 0,
      reasoning: prediction?.reasoning ?? "",
      estimated: true,
    },
  };
}

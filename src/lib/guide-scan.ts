import { reviewedPairedSeoGuide } from "@/lib/seo-guide-links";
import { seoPagePath, type SeoDupe, type SeoPageEntry, type SeoVerdict } from "@/lib/seo-pages";
import { matchReviewedGuideFromScan, matchReviewedWorthItGuide } from "@/lib/guide-match";
import { namesLookLikeSameProduct } from "@/lib/product-match";
import { parseScanIntent } from "@/lib/scan-intent";
import type { Alternative, AnalyzeInput, ProductAnalysis, ScanIntent } from "@/lib/types";
import { formatPrice } from "@/lib/utils";
import { refineAlternatives } from "@/lib/alternatives";

const GUIDE_VERDICT: Record<SeoVerdict, ProductAnalysis["verdict"]["recommendation"]> = {
  Buy: "buy",
  Wait: "wait",
  Skip: "skip",
};

const GUIDE_SCORE: Record<SeoVerdict, number> = {
  Buy: 8,
  Wait: 5.5,
  Skip: 3.5,
};

const MULTI_WORD_BRANDS = [
  "North Face",
  "New Balance",
  "Dr. Martens",
  "Marc Jacobs",
  "Alo Yoga",
  "Sol de Janeiro",
];

function scanIntentOf(input?: AnalyzeInput, analysis?: ProductAnalysis): ScanIntent {
  if (input?.intent) return parseScanIntent(input.intent);
  return parseScanIntent(analysis?.intent);
}

function inputQuery(input?: AnalyzeInput): { query?: string; url?: string } {
  if (!input) return {};
  if (input.type === "text") return { query: input.query };
  if (input.type === "url") return { url: input.url };
  return {};
}

export function splitGuideItemName(itemName: string): { brand: string; name: string } {
  const trimmed = itemName.trim();
  const lower = trimmed.toLowerCase();
  for (const brand of MULTI_WORD_BRANDS) {
    if (lower.startsWith(brand.toLowerCase())) {
      return { brand, name: trimmed.slice(brand.length).trim() || trimmed };
    }
  }
  const [brand, ...rest] = trimmed.split(/\s+/);
  return { brand: brand ?? trimmed, name: rest.join(" ") || trimmed };
}

function clipWords(text: string, max: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.join(" ");
  return words.slice(0, max).join(" ");
}

function clipSentences(text: string, maxWords: number): string {
  const sentences = text
    .trim()
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const picked: string[] = [];
  let count = 0;
  const membership = sentences.find((sentence) => /membership|subscription/i.test(sentence));

  for (const sentence of sentences) {
    const words = sentence.split(/\s+/).length;
    if (picked.length > 0 && count + words > maxWords) break;
    picked.push(sentence);
    count += words;
    if (count >= maxWords) break;
  }

  if (membership && !picked.includes(membership)) {
    const next = [picked[0], membership].filter(Boolean);
    if (next.join(" ").split(/\s+/).length <= maxWords + 12) return next.join(" ");
  }

  return picked.join(" ") || clipWords(text, maxWords);
}

function guidePriceLabel(guide: SeoPageEntry): string {
  const low = formatPrice(guide.priceEstimate.low);
  const high = formatPrice(guide.priceEstimate.high);
  return low === high ? low : `${low}–${high}`;
}

function cheaperDupes(guide: SeoPageEntry, itemPrice: number): SeoDupe[] {
  return guide.dupes.filter((dupe) => dupe.estimatedPrice < itemPrice);
}

export function reviewedGuideBrief(guide: SeoPageEntry, intent: ScanIntent): string {
  const cheaper = cheaperDupes(guide, guide.priceEstimate.low)
    .map((dupe) => `${dupe.name} at ${formatPrice(dupe.estimatedPrice)}`)
    .join("; ");
  const pair = reviewedPairedSeoGuide(guide);
  const pairLine = pair
    ? `Paired dupes guide verdict: ${pair.verdict}.`
    : "";
  const situation =
    intent === "return_check"
      ? "The shopper already owns this item. Use the guide facts, then give keep, return, or exchange."
      : `Reviewed verdict: ${guide.verdict}. If the shopper's verified price, variant, or situation differs, you may differ and must explain why.`;

  return [
    `A reviewed Forma guide covers ${guide.itemName} (${seoPagePath(guide)}).`,
    situation,
    `Guide reasoning: ${guide.reasoning}`,
    `Guide price estimate: ${guidePriceLabel(guide)}, checked ${guide.priceEstimate.checkedOn}. These figures are estimates.`,
    cheaper ? `Reviewed cheaper alternatives: ${cheaper}.` : "",
    pairLine,
    "Do not invent prices, ratings, review counts, or stats. Use only figures from this guide or from the shopper's listing.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function guideBriefForInput(input: AnalyzeInput): string | undefined {
  if (input.type === "image") return undefined;
  const text = input.type === "text" ? input.query : input.url;
  const match = matchReviewedWorthItGuide(text);
  if (!match) return undefined;
  return reviewedGuideBrief(match.guide, scanIntentOf(input));
}

function alternativeFromDupe(dupe: SeoDupe, itemPrice: number): Alternative {
  const { brand, name } = splitGuideItemName(dupe.name);
  const cheaper = dupe.estimatedPrice < itemPrice;
  return {
    name,
    brand,
    price: dupe.estimatedPrice,
    imageUrl: "",
    url: dupe.sources[0]?.url ?? "",
    matchScore: cheaper ? 92 : 80,
    reason: clipWords(dupe.why, 12),
    tier: cheaper ? "dupe" : "similar",
    estimated: true,
    priceVerified: false,
  };
}

function applyGuideIdentity(analysis: ProductAnalysis, guide: SeoPageEntry): ProductAnalysis {
  const { brand, name } = splitGuideItemName(guide.itemName);
  return {
    ...analysis,
    identifiedProduct: {
      ...analysis.identifiedProduct,
      brand,
      name,
      category: guide.category,
      estimatedRetailPrice: guide.priceEstimate.low,
      description: clipSentences(guide.reasoning.replace(/^(Buy|Wait|Skip)\.\s*/, ""), 28),
      imageUrl: undefined,
      colors: [],
      materials: [],
      style: [],
      confidence: Math.max(analysis.identifiedProduct.confidence ?? 0, 0.86),
    },
    reviewSummary: {
      ...analysis.reviewSummary,
      overallRating: 0,
      totalReviews: 0,
      pros: [],
      cons: [],
      summary: clipSentences(guide.reasoning.replace(/^(Buy|Wait|Skip)\.\s*/, ""), 28),
    },
    outfitSuggestions: [],
    wardrobeMatches: [],
    stylingTips: [],
  };
}

function applyGuidePrices(analysis: ProductAnalysis, guide: SeoPageEntry): ProductAnalysis {
  if (analysis.lowestPrice?.priceVerified) return analysis;
  const prices = guide.priceEstimate.sources.map((source) => ({
    retailer: source.retailer,
    price: source.price,
    url: source.url,
    inStock: true,
    priceVerified: false,
    estimated: true as const,
  }));
  if (prices.length === 0) return analysis;
  const lowest = [...prices].sort((a, b) => a.price - b.price)[0]!;
  return {
    ...analysis,
    prices,
    lowestPrice: lowest,
    identifiedProduct: {
      ...analysis.identifiedProduct,
      estimatedRetailPrice: lowest.price,
    },
  };
}

function applyGuideAlternatives(analysis: ProductAnalysis, guide: SeoPageEntry): ProductAnalysis {
  const itemPrice = analysis.lowestPrice?.price || guide.priceEstimate.low;
  const fromGuide = guide.dupes.map((dupe) => alternativeFromDupe(dupe, itemPrice));
  return {
    ...analysis,
    alternatives: refineAlternatives(fromGuide, analysis.identifiedProduct, itemPrice),
  };
}

function pricesDifferEnough(live: number, guide: SeoPageEntry): "lower" | "higher" | null {
  if (!Number.isFinite(live) || live <= 0) return null;
  if (live <= guide.priceEstimate.low * 0.85) return "lower";
  if (live >= guide.priceEstimate.high * 1.15) return "higher";
  return null;
}

function alignedHeadline(guide: SeoPageEntry): string {
  if (guide.verdict === "Wait") return clipWords(`Wait on the ${guide.itemName} at the listed price`, 12);
  if (guide.verdict === "Skip") return clipWords(`Skip the ${guide.itemName} at the listed price`, 12);
  return clipWords(`Buy the ${guide.itemName} if the listed price still holds`, 12);
}

function alignedReasoning(guide: SeoPageEntry): string {
  return clipSentences(guide.reasoning.replace(/^(Buy|Wait|Skip)\.\s*/, ""), 40);
}

function justifiedDifferenceCopy(
  guide: SeoPageEntry,
  livePrice: number,
  direction: "lower" | "higher"
): { recommendation: ProductAnalysis["verdict"]["recommendation"]; headline: string; reasoning: string } {
  const listed = guidePriceLabel(guide);
  const seen = formatPrice(livePrice);
  if (direction === "lower") {
    return {
      recommendation: guide.verdict === "Skip" ? "wait" : "buy",
      headline: clipWords(`This listing is ${seen}, below the reviewed ${listed} range`, 12),
      reasoning: clipWords(
        `Forma's reviewed guide says ${guide.verdict} at ${listed}. This scan found ${seen}, a different price, so the call follows the listing.`,
        40
      ),
    };
  }
  return {
    recommendation: guide.verdict === "Buy" ? "wait" : GUIDE_VERDICT[guide.verdict],
    headline: clipWords(`This listing is ${seen}, above the reviewed ${listed} range`, 12),
    reasoning: clipWords(
      `Forma's reviewed guide says ${guide.verdict} at ${listed}. This scan found ${seen}, a higher price, so waiting is the clearer call.`,
      40
    ),
  };
}

function shouldRewriteIdentity(
  analysis: ProductAnalysis,
  guide: SeoPageEntry,
  input?: AnalyzeInput
): boolean {
  if (!input || input.type === "image") return false;
  const query = input.type === "text" ? input.query : input.url;
  const queryMatch = matchReviewedWorthItGuide(query);
  if (!queryMatch || queryMatch.guide.slug !== guide.slug) return false;
  const { brand, name } = splitGuideItemName(guide.itemName);
  return !namesLookLikeSameProduct(
    analysis.identifiedProduct.brand,
    analysis.identifiedProduct.name,
    brand,
    name
  );
}

export function matchGuideForAnalysis(
  analysis: ProductAnalysis,
  input?: AnalyzeInput
): SeoPageEntry | undefined {
  const source = inputQuery(input);
  return matchReviewedGuideFromScan({
    ...source,
    brand: analysis.identifiedProduct.brand,
    name: analysis.identifiedProduct.name,
  })?.guide;
}

/** Apply reviewed guide identity, prices, and alternatives. Safe to run before link enrichment. */
export function applyReviewedGuideBeforeEnrichment(
  analysis: ProductAnalysis,
  input?: AnalyzeInput
): ProductAnalysis {
  const guide = matchGuideForAnalysis(analysis, input);
  if (!guide) {
    return {
      ...analysis,
      alternatives: refineAlternatives(
        analysis.alternatives,
        analysis.identifiedProduct,
        analysis.lowestPrice?.price ?? 0
      ),
    };
  }

  let next = analysis;
  if (shouldRewriteIdentity(next, guide, input)) {
    next = applyGuideIdentity(next, guide);
  }
  next = applyGuidePrices(next, guide);
  next = applyGuideAlternatives(next, guide);
  return next;
}

/** Align the buy-check verdict with the reviewed guide unless a verified price justifies a difference. */
export function applyReviewedGuideAfterEnrichment(
  analysis: ProductAnalysis,
  input?: AnalyzeInput
): ProductAnalysis {
  const intent = scanIntentOf(input, analysis);
  const guide = matchGuideForAnalysis(analysis, input);
  const itemPrice = analysis.lowestPrice?.price ?? 0;
  const refined = {
    ...analysis,
    alternatives: refineAlternatives(analysis.alternatives, analysis.identifiedProduct, itemPrice),
  };
  if (!guide) return refined;

  let next = applyGuideAlternatives(refined, guide);
  next = {
    ...next,
    alternatives: refineAlternatives(next.alternatives, next.identifiedProduct, next.lowestPrice.price),
  };

  if (intent === "return_check") return next;

  const liveVerified = next.lowestPrice.priceVerified === true;
  const difference = liveVerified ? pricesDifferEnough(next.lowestPrice.price, guide) : null;
  if (difference) {
    const copy = justifiedDifferenceCopy(guide, next.lowestPrice.price, difference);
    return {
      ...next,
      verdict: {
        ...next.verdict,
        recommendation: copy.recommendation,
        headline: copy.headline,
        reasoning: copy.reasoning,
      },
    };
  }

  const recommendation = GUIDE_VERDICT[guide.verdict];
  if (next.verdict.recommendation === recommendation) {
    const mentionsGuide = /reviewed guide/i.test(`${next.verdict.headline} ${next.verdict.reasoning}`);
    if (mentionsGuide) return next;
  }

  return {
    ...next,
    verdict: {
      ...next.verdict,
      recommendation,
      headline: alignedHeadline(guide),
      reasoning: alignedReasoning(guide),
      worthItScore: GUIDE_SCORE[guide.verdict],
    },
  };
}

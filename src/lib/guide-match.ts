import { publishedWorthItPages, type SeoPageEntry } from "@/lib/seo-pages";
import {
  modelNumbers,
  productTokens,
  sizeNumbers,
} from "@/lib/product-match";

export type GuideMatch = {
  guide: SeoPageEntry;
  score: number;
};

const MIN_TOKEN_HITS = 2;
const MIN_COVERAGE = 0.6;
const EXCLUSIVE_VARIANTS = [["low", "high", "mid"]] as const;

function distinctiveTokens(value: string): string[] {
  return productTokens(value).filter((token) => token.length > 1 || /^\d$/.test(token));
}

function brandToken(itemName: string): string | undefined {
  return distinctiveTokens(itemName)[0];
}

function coverage(guideTokens: readonly string[], candidate: ReadonlySet<string>): number {
  if (guideTokens.length === 0) return 0;
  const hits = guideTokens.filter((token) => candidate.has(token)).length;
  return hits / guideTokens.length;
}

function modelConflict(guideName: string, candidateText: string): boolean {
  const guideModels = modelNumbers(guideName);
  const candidateModels = modelNumbers(candidateText);
  if (guideModels.length === 0 || candidateModels.length === 0) return false;
  return (
    guideModels.some((number) => !candidateModels.includes(number)) ||
    candidateModels.some((number) => !guideModels.includes(number))
  );
}

function sizeConflict(guideName: string, candidateText: string): boolean {
  const guideSizes = sizeNumbers(guideName);
  const candidateSizes = sizeNumbers(candidateText);
  if (guideSizes.length === 0 || candidateSizes.length === 0) return false;
  return candidateSizes.some((size) => !guideSizes.includes(size));
}

function slugText(slug: string): string {
  return slug.replace(/-/g, " ");
}

function variantConflict(guideName: string, candidateText: string): boolean {
  const guide = new Set(productTokens(guideName));
  const candidate = new Set(productTokens(candidateText));
  for (const group of EXCLUSIVE_VARIANTS) {
    const guideHit = group.find((token) => guide.has(token));
    const candidateHit = group.find((token) => candidate.has(token));
    if (guideHit && candidateHit && guideHit !== candidateHit) return true;
  }
  return false;
}

/**
 * Match a shopper query or identified product to a reviewed worth-it guide.
 * Unreviewed placeholders never match. Different model numbers stay distinct.
 */
export function matchReviewedWorthItGuide(
  candidateText: string,
  pages: readonly SeoPageEntry[] = publishedWorthItPages()
): GuideMatch | undefined {
  const text = candidateText.trim();
  if (!text) return undefined;

  const candidate = new Set(distinctiveTokens(`${text} ${slugText(text)}`));
  if (candidate.size === 0) return undefined;

  let best: GuideMatch | undefined;

  for (const guide of pages) {
    if (!guide.reviewed || guide.type !== "worth-it") continue;

    const nameTokens = distinctiveTokens(guide.itemName);
    if (nameTokens.length === 0) continue;

    const brand = brandToken(guide.itemName);
    if (brand && !candidate.has(brand) && !text.toLowerCase().includes(guide.slug.replace(/-/g, ""))) {
      const slugHit = distinctiveTokens(slugText(guide.slug)).every((token) => candidate.has(token));
      if (!slugHit) continue;
    }

    const guideModels = modelNumbers(guide.itemName);
    const candidateModels = modelNumbers(text);
    if (guideModels.length > 0 && !guideModels.every((number) => candidateModels.includes(number) || candidate.has(number))) {
      continue;
    }
    if (modelConflict(guide.itemName, text)) continue;
    if (sizeConflict(guide.itemName, text)) continue;
    if (variantConflict(guide.itemName, text)) continue;

    const hits = nameTokens.filter((token) => candidate.has(token)).length;
    if (hits < Math.min(MIN_TOKEN_HITS, nameTokens.length)) continue;

    const score = coverage(nameTokens, candidate) * 10 + hits + guideModels.length * 2;
    if (coverage(nameTokens, candidate) < MIN_COVERAGE && hits < nameTokens.length) continue;
    if (!best || score > best.score) best = { guide, score };
  }

  return best;
}

export function matchReviewedGuideFromScan(input: {
  query?: string;
  url?: string;
  brand?: string;
  name?: string;
}): GuideMatch | undefined {
  const identified = [input.brand, input.name].filter(Boolean).join(" ").trim();
  const fromIdentity = identified ? matchReviewedWorthItGuide(identified) : undefined;
  const fromQuery = input.query ? matchReviewedWorthItGuide(input.query) : undefined;
  const fromUrl = input.url ? matchReviewedWorthItGuide(input.url) : undefined;

  if (fromIdentity && fromQuery && fromIdentity.guide.slug !== fromQuery.guide.slug) {
    return fromIdentity;
  }
  return fromIdentity ?? fromQuery ?? fromUrl;
}

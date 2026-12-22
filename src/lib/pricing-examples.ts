import {
  getSeoPage,
  priceEstimateSentence,
  seoPagePath,
  seoPages,
  type SeoPageEntry,
  type SeoPageType,
  type SeoVerdict,
} from "@/lib/seo-pages";

export type PricingExampleRef = {
  type: SeoPageType;
  slug: string;
  verdict: SeoVerdict;
};

/** Reviewed live guides used as public Buy / Wait / Skip examples on /pricing. */
export const PRICING_EXAMPLE_REFS: readonly PricingExampleRef[] = [
  { type: "worth-it", slug: "aritzia-super-puff", verdict: "Buy" },
  { type: "dupes", slug: "lululemon-align-pant-dupes", verdict: "Wait" },
  { type: "dupes", slug: "stanley-quencher-dupes", verdict: "Skip" },
];

export type PricingExampleVerdict = {
  slug: string;
  type: SeoPageType;
  verdict: SeoVerdict;
  itemName: string;
  headline: string;
  priceNote: string;
  href: string;
  reviewed: true;
};

function sentences(text: string): string[] {
  const parts = text.match(/.*?[.!?]+(?=\s|$)/g) ?? [];
  const consumed = parts.join("");
  const rest = text.slice(consumed.length).trim();
  const sentences = parts.map((part) => part.trim()).filter(Boolean);
  if (rest) sentences.push(rest);
  return sentences.length > 0 ? sentences : [text.trim()].filter(Boolean);
}

/** First useful sentence from a reviewed guide, without inventing a new claim. */
export function pricingExampleHeadline(reasoning: string): string {
  const parts = sentences(reasoning);
  const first = parts[0] ?? reasoning.trim();
  if (first.length >= 40) return first;
  return parts.slice(0, 2).join(" ").trim() || reasoning.trim();
}

function requireReviewedExample(
  ref: PricingExampleRef,
  pages: readonly SeoPageEntry[]
): SeoPageEntry {
  const entry = getSeoPage(ref.type, ref.slug, pages);
  if (!entry) {
    throw new Error(`Pricing example ${ref.type}/${ref.slug} is missing from content/seo-pages.json`);
  }
  if (!entry.reviewed) {
    throw new Error(`Pricing example ${ref.slug} must be a reviewed guide`);
  }
  if (entry.verdict !== ref.verdict) {
    throw new Error(`Pricing example ${ref.slug} must be a ${ref.verdict} verdict`);
  }
  return entry;
}

export function pricingExampleVerdicts(
  pages: readonly SeoPageEntry[] = seoPages
): PricingExampleVerdict[] {
  return PRICING_EXAMPLE_REFS.map((ref) => {
    const entry = requireReviewedExample(ref, pages);
    return {
      slug: entry.slug,
      type: entry.type,
      verdict: entry.verdict,
      itemName: entry.itemName,
      headline: pricingExampleHeadline(entry.reasoning),
      priceNote: priceEstimateSentence(entry),
      href: seoPagePath(entry),
      reviewed: true,
    };
  });
}

import type { GuideIndexCardData } from "@/lib/guide-index-filter";
import {
  priceEstimateSentence,
  seoPageHeading,
  seoPagePath,
  type SeoPageEntry,
} from "@/lib/seo-pages";

export function guideIndexCards(entries: readonly SeoPageEntry[]): GuideIndexCardData[] {
  return entries.map((entry) => ({
    slug: entry.slug,
    itemName: entry.itemName,
    category: entry.category,
    occasion: entry.occasion,
    verdict: entry.verdict,
    href: seoPagePath(entry),
    heading: seoPageHeading(entry),
    priceLabel: priceEstimateSentence(entry),
  }));
}

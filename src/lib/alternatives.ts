import { namesLookLikeSameProduct } from "./product-match";

export type AlternativeTier = "premium" | "similar" | "dupe";

/**
 * Cheaper alternatives first, premium last. A "budget dupe" that costs more
 * than the item is relabeled similar so the badge matches the price.
 */
export function orderAlternatives<T extends { price: number; tier: AlternativeTier }>(
  alternatives: readonly T[],
  estimate: number
): T[] {
  const adjusted = alternatives.map((alt) => {
    if (alt.tier === "dupe" && Number.isFinite(estimate) && estimate > 0 && alt.price > estimate) {
      return { ...alt, tier: "similar" as const };
    }
    return alt;
  });

  return [...adjusted].sort((a, b) => {
    const rank = (tier: AlternativeTier) => (tier === "premium" ? 1 : 0);
    const byTier = rank(a.tier) - rank(b.tier);
    if (byTier !== 0) return byTier;
    return a.price - b.price;
  });
}

/**
 * Drop the scanned product itself, keep cheaper dupes actually cheaper, and
 * cap the list at the three cards the verdict shows.
 */
export function refineAlternatives<
  T extends { brand: string; name: string; price: number; tier: AlternativeTier },
>(
  alternatives: readonly T[],
  product: { brand: string; name: string },
  estimate: number
): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];

  for (const alt of alternatives) {
    if (!alt.name?.trim() && !alt.brand?.trim()) continue;
    if (namesLookLikeSameProduct(product.brand, product.name, alt.brand, alt.name)) continue;
    const key = `${alt.brand} ${alt.name}`.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(alt);
  }

  return orderAlternatives(kept, estimate).slice(0, 3);
}

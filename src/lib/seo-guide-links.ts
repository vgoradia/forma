import {
  seoPages,
  type SeoPageEntry,
  type SeoPageType,
} from "@/lib/seo-pages";

export const RELATED_GUIDE_LIMIT = 4;

const PAIR_SCORE_MIN = 4;

type GuideKey = `${SeoPageType}:${string}`;

function guideKey(entry: Pick<SeoPageEntry, "type" | "slug">): GuideKey {
  return `${entry.type}:${entry.slug}`;
}

function guideTokens(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 1 && token !== "dupes");
}

function tokenOverlap(left: string, right: string): number {
  const rightTokens = new Set(guideTokens(right));
  let overlap = 0;
  for (const token of guideTokens(left)) {
    if (rightTokens.has(token)) overlap += 1;
  }
  return overlap;
}

function dupesSlugFor(worthItSlug: string): string {
  return `${worthItSlug}-dupes`;
}

function pairScore(worthIt: SeoPageEntry, dupes: SeoPageEntry): number {
  const slugOverlap = tokenOverlap(worthIt.slug, dupes.slug);
  const nameOverlap = tokenOverlap(worthIt.itemName, dupes.itemName);
  if (slugOverlap < 2 && nameOverlap < 2) return 0;
  return slugOverlap * 4 + nameOverlap * 3 + (worthIt.category === dupes.category ? 1 : 0);
}

function compareSlug(left: SeoPageEntry, right: SeoPageEntry): number {
  return left.slug.localeCompare(right.slug) || left.type.localeCompare(right.type);
}

/**
 * Pair worth-it and dupes guides from content, without a hardcoded slug list.
 * Exact `{slug}` / `{slug}-dupes` matches win first. Remaining guides pair by
 * slug and item-name token overlap so new reviewed entries work automatically.
 */
export function seoGuidePairMap(
  pages: readonly SeoPageEntry[] = seoPages
): Map<GuideKey, SeoPageEntry> {
  const worthItPages = pages.filter((page) => page.type === "worth-it").sort(compareSlug);
  const dupesPages = pages.filter((page) => page.type === "dupes").sort(compareSlug);
  const pairs = new Map<GuideKey, SeoPageEntry>();
  const usedWorthIt = new Set<string>();
  const usedDupes = new Set<string>();

  const assign = (worthIt: SeoPageEntry, dupes: SeoPageEntry) => {
    pairs.set(guideKey(worthIt), dupes);
    pairs.set(guideKey(dupes), worthIt);
    usedWorthIt.add(worthIt.slug);
    usedDupes.add(dupes.slug);
  };

  for (const worthIt of worthItPages) {
    const dupes = dupesPages.find((page) => page.slug === dupesSlugFor(worthIt.slug));
    if (dupes) assign(worthIt, dupes);
  }

  const candidates: Array<{ worthIt: SeoPageEntry; dupes: SeoPageEntry; score: number }> = [];
  for (const worthIt of worthItPages) {
    if (usedWorthIt.has(worthIt.slug)) continue;
    for (const dupes of dupesPages) {
      if (usedDupes.has(dupes.slug)) continue;
      const score = pairScore(worthIt, dupes);
      if (score >= PAIR_SCORE_MIN) candidates.push({ worthIt, dupes, score });
    }
  }

  candidates.sort(
    (left, right) =>
      right.score - left.score ||
      left.worthIt.slug.localeCompare(right.worthIt.slug) ||
      left.dupes.slug.localeCompare(right.dupes.slug)
  );

  for (const candidate of candidates) {
    if (usedWorthIt.has(candidate.worthIt.slug) || usedDupes.has(candidate.dupes.slug)) continue;
    assign(candidate.worthIt, candidate.dupes);
  }

  return pairs;
}

export function pairedSeoGuide(
  entry: SeoPageEntry,
  pages: readonly SeoPageEntry[] = seoPages
): SeoPageEntry | undefined {
  return seoGuidePairMap(pages).get(guideKey(entry));
}

/** Pair link target. Unreviewed placeholders stay unpublished even on preview. */
export function reviewedPairedSeoGuide(
  entry: SeoPageEntry,
  pages: readonly SeoPageEntry[] = seoPages
): SeoPageEntry | undefined {
  const pair = pairedSeoGuide(entry, pages);
  return pair?.reviewed ? pair : undefined;
}

function rotateFromSlug(entries: readonly SeoPageEntry[], slug: string): SeoPageEntry[] {
  const sorted = [...entries].sort(compareSlug);
  if (sorted.length === 0) return sorted;
  const start = sorted.findIndex((entry) => entry.slug.localeCompare(slug) > 0);
  const index = start === -1 ? 0 : start;
  return [...sorted.slice(index), ...sorted.slice(0, index)];
}

/**
 * Related reviewed guides for internal linking.
 * Same category first, then other reviewed guides. Order is stable across builds.
 */
export function relatedReviewedGuides(
  entry: SeoPageEntry,
  pages: readonly SeoPageEntry[] = seoPages,
  limit = RELATED_GUIDE_LIMIT
): SeoPageEntry[] {
  const pair = pairedSeoGuide(entry, pages);
  const excluded = new Set<GuideKey>([guideKey(entry)]);
  if (pair) excluded.add(guideKey(pair));

  const candidates = pages.filter((page) => page.reviewed && !excluded.has(guideKey(page)));
  const sameCategory = rotateFromSlug(
    candidates.filter((page) => page.category === entry.category),
    entry.slug
  );
  const otherCategories = rotateFromSlug(
    candidates.filter((page) => page.category !== entry.category),
    entry.slug
  );
  const ordered = [...sameCategory, ...otherCategories];
  const pairs = seoGuidePairMap(pages);
  const selected: SeoPageEntry[] = [];
  const seen = new Set<GuideKey>();

  const take = (guide: SeoPageEntry) => {
    const key = guideKey(guide);
    if (seen.has(key) || selected.length >= limit) return;
    seen.add(key);
    selected.push(guide);
    const counterpart = pairs.get(key);
    if (counterpart) seen.add(guideKey(counterpart));
  };

  for (const guide of ordered) take(guide);
  if (selected.length < limit) {
    seen.clear();
    for (const guide of selected) seen.add(guideKey(guide));
    for (const guide of ordered) {
      if (selected.length >= limit) break;
      if (seen.has(guideKey(guide))) continue;
      seen.add(guideKey(guide));
      selected.push(guide);
    }
  }

  return selected;
}

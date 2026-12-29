export const GUIDE_INDEX_ALL = "All";
export const GUIDE_VERDICT_FILTERS = ["All", "Buy", "Wait", "Skip"] as const;

export type GuideVerdictFilter = (typeof GUIDE_VERDICT_FILTERS)[number];
export type GuideVerdict = Exclude<GuideVerdictFilter, "All">;

export type GuideIndexFilterable = {
  slug: string;
  itemName: string;
  category: string;
  occasion?: string;
  verdict: string;
};

export type GuideIndexCardData = GuideIndexFilterable & {
  href: string;
  heading: string;
  priceLabel: string;
  verdict: GuideVerdict;
};

export type GuideIndexFilters = {
  query: string;
  category: string;
  occasion: string;
  verdict: GuideVerdictFilter;
};

export const DEFAULT_GUIDE_INDEX_FILTERS: GuideIndexFilters = {
  query: "",
  category: GUIDE_INDEX_ALL,
  occasion: GUIDE_INDEX_ALL,
  verdict: GUIDE_INDEX_ALL,
};

export function guideIndexVerdictFilters(entries: readonly GuideIndexFilterable[]): GuideVerdictFilter[] {
  const present = new Set(entries.map((entry) => entry.verdict));
  return GUIDE_VERDICT_FILTERS.filter((verdict) => verdict === GUIDE_INDEX_ALL || present.has(verdict));
}

export function guideIndexCategories(entries: readonly GuideIndexFilterable[]): string[] {
  const seen = new Set<string>();
  const categories: string[] = [];
  for (const entry of entries) {
    const category = entry.category.trim();
    if (!category || seen.has(category)) continue;
    seen.add(category);
    categories.push(category);
  }
  return categories.sort((left, right) => left.localeCompare(right));
}

export function guideIndexOccasions(entries: readonly GuideIndexFilterable[]): string[] {
  const seen = new Set<string>();
  const occasions: string[] = [];
  for (const entry of entries) {
    const occasion = entry.occasion?.trim();
    if (!occasion || seen.has(occasion)) continue;
    seen.add(occasion);
    occasions.push(occasion);
  }
  return occasions.sort((left, right) => left.localeCompare(right));
}

export function guideMatchesQuery(entry: GuideIndexFilterable, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [entry.itemName, entry.category, entry.occasion ?? "", entry.slug, entry.verdict].some((field) =>
    field.toLowerCase().includes(needle)
  );
}

export function filterGuideIndex<T extends GuideIndexFilterable>(
  entries: readonly T[],
  filters: GuideIndexFilters
): T[] {
  const category = filters.category.trim();
  const verdict = filters.verdict;
  const occasion = (filters.occasion ?? GUIDE_INDEX_ALL).trim();
  return entries.filter((entry) => {
    if (category && category !== GUIDE_INDEX_ALL && entry.category !== category) return false;
    if (occasion && occasion !== GUIDE_INDEX_ALL && entry.occasion !== occasion) return false;
    if (verdict !== GUIDE_INDEX_ALL && entry.verdict !== verdict) return false;
    return guideMatchesQuery(entry, filters.query);
  });
}

export function guideIndexFiltersAreDefault(filters: GuideIndexFilters): boolean {
  return (
    filters.query.trim() === "" &&
    (filters.category === GUIDE_INDEX_ALL || filters.category.trim() === "") &&
    (filters.occasion === GUIDE_INDEX_ALL || (filters.occasion ?? "").trim() === "") &&
    filters.verdict === GUIDE_INDEX_ALL
  );
}

export function guideIndexResultLabel(shown: number, total: number): string {
  return `Showing ${shown} of ${total} guides`;
}

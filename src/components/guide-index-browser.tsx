"use client";

import { useId, useMemo, useState } from "react";
import { GuideIndexCard } from "@/components/guide-index-card";
import {
  DEFAULT_GUIDE_INDEX_FILTERS,
  GUIDE_INDEX_ALL,
  filterGuideIndex,
  guideIndexCategories,
  guideIndexOccasions,
  guideIndexResultLabel,
  guideIndexVerdictFilters,
  type GuideIndexCardData,
  type GuideIndexFilters,
  type GuideVerdictFilter,
} from "@/lib/guide-index-filter";
import { cn } from "@/lib/utils";

function FilterPills({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const selected = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option)}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition",
              selected
                ? "border-forma-primary bg-forma-primary text-white"
                : "border-forma-border bg-white text-gray-900 hover:border-indigo-200"
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export function GuideIndexBrowser({
  entries,
  searchLabel = "Search guides",
}: {
  entries: readonly GuideIndexCardData[];
  searchLabel?: string;
}) {
  const searchId = useId();
  const [filters, setFilters] = useState<GuideIndexFilters>(DEFAULT_GUIDE_INDEX_FILTERS);
  const categories = useMemo(() => [GUIDE_INDEX_ALL, ...guideIndexCategories(entries)], [entries]);
  const occasions = useMemo(() => guideIndexOccasions(entries), [entries]);
  const verdicts = useMemo(() => guideIndexVerdictFilters(entries), [entries]);
  const visible = useMemo(() => filterGuideIndex(entries, filters), [entries, filters]);
  const visibleSlugs = useMemo(() => new Set(visible.map((entry) => entry.slug)), [visible]);
  const total = entries.length;
  const showEmpty = total > 0 && visible.length === 0;

  function resetFilters() {
    setFilters(DEFAULT_GUIDE_INDEX_FILTERS);
  }

  return (
    <div className="mt-8 min-w-0">
      <div className="space-y-3">
        <label htmlFor={searchId} className="sr-only">
          {searchLabel}
        </label>
        <input
          id={searchId}
          type="search"
          value={filters.query}
          onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
          placeholder="Search by item, category, occasion, or verdict"
          autoComplete="off"
          className="w-full min-w-0 rounded-xl border border-forma-border bg-white px-4 text-sm text-gray-900 outline-none placeholder:text-forma-muted focus-visible:border-forma-primary focus-visible:ring-2 focus-visible:ring-forma-primary/20"
        />

        <FilterPills
          label="Filter by category"
          options={categories}
          value={filters.category}
          onChange={(category) => setFilters((current) => ({ ...current, category }))}
        />

        {occasions.length > 0 ? (
          <FilterPills
            label="Filter by occasion"
            options={[GUIDE_INDEX_ALL, ...occasions]}
            value={filters.occasion}
            onChange={(occasion) => setFilters((current) => ({ ...current, occasion }))}
          />
        ) : null}

        <FilterPills
          label="Filter by verdict"
          options={verdicts}
          value={filters.verdict}
          onChange={(verdict) =>
            setFilters((current) => ({ ...current, verdict: verdict as GuideVerdictFilter }))
          }
        />

        <p className="text-sm text-forma-muted" aria-live="polite">
          {guideIndexResultLabel(visible.length, total)}
        </p>
      </div>

      {showEmpty ? (
        <div className="mt-6 rounded-2xl border border-forma-border bg-white p-4">
          <p className="text-sm leading-relaxed text-forma-muted">No guides match those filters.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-forma-primary px-4 py-2 text-sm font-semibold text-white"
          >
            Reset filters
          </button>
        </div>
      ) : null}

      <ul className={cn("mt-6 space-y-3", showEmpty && "hidden")} hidden={showEmpty || undefined}>
        {entries.map((entry) => {
          const matched = visibleSlugs.has(entry.slug);
          return (
            <li key={entry.slug} hidden={!matched || undefined} className={matched ? undefined : "hidden"}>
              <GuideIndexCard entry={entry} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

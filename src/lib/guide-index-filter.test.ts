import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { guideIndexCards } from "@/lib/guide-index-cards";
import {
  DEFAULT_GUIDE_INDEX_FILTERS,
  GUIDE_VERDICT_FILTERS,
  filterGuideIndex,
  guideIndexCategories,
  guideIndexFiltersAreDefault,
  guideIndexOccasions,
  guideIndexResultLabel,
  guideIndexVerdictFilters,
  guideMatchesQuery,
  type GuideIndexFilterable,
} from "@/lib/guide-index-filter";
import { publishedDupesPages, publishedWorthItPages, seoPagePath } from "@/lib/seo-pages";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

const FIXTURES: GuideIndexFilterable[] = [
  { slug: "nike-dunk-low", itemName: "Nike Dunk Low", category: "Shoes", verdict: "Buy" },
  { slug: "ugg-classic-ultra-mini", itemName: "UGG Classic Ultra Mini", category: "Boots", verdict: "Wait" },
  { slug: "stanley-quencher", itemName: "Stanley Quencher", category: "Home & Lifestyle", verdict: "Skip" },
  { slug: "coach-tabby-shoulder-bag-26", itemName: "Coach Tabby Shoulder Bag 26", category: "Bags", verdict: "Wait" },
];

describe("guide index filters", () => {
  it("matches item name, category, slug, or verdict case-insensitively", () => {
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "dunk"), true);
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "SHOES"), true);
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "Nike-Dunk"), true);
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "buy"), true);
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "ugg"), false);
    assert.equal(guideMatchesQuery(FIXTURES[0]!, "   "), true);
  });

  it("filters by query, category, and verdict together", () => {
    assert.deepEqual(
      filterGuideIndex(FIXTURES, DEFAULT_GUIDE_INDEX_FILTERS).map((entry) => entry.slug),
      FIXTURES.map((entry) => entry.slug)
    );
    assert.deepEqual(
      filterGuideIndex(FIXTURES, { query: "wait", category: "All", occasion: "All", verdict: "All" }).map((entry) => entry.slug),
      ["ugg-classic-ultra-mini", "coach-tabby-shoulder-bag-26"]
    );
    assert.deepEqual(
      filterGuideIndex(FIXTURES, { query: "", category: "Bags", occasion: "All", verdict: "All" }).map((entry) => entry.slug),
      ["coach-tabby-shoulder-bag-26"]
    );
    assert.deepEqual(
      filterGuideIndex(FIXTURES, { query: "", category: "All", occasion: "All", verdict: "Skip" }).map((entry) => entry.slug),
      ["stanley-quencher"]
    );
    assert.deepEqual(
      filterGuideIndex(FIXTURES, { query: "coach", category: "Bags", occasion: "All", verdict: "Wait" }).map((entry) => entry.slug),
      ["coach-tabby-shoulder-bag-26"]
    );
    assert.deepEqual(filterGuideIndex(FIXTURES, { query: "nuptse", category: "All", occasion: "All", verdict: "All" }), []);
    assert.equal(guideIndexFiltersAreDefault(DEFAULT_GUIDE_INDEX_FILTERS), true);
    assert.equal(guideIndexFiltersAreDefault({ query: "  ", category: "All", occasion: "All", verdict: "All" }), true);
    assert.equal(guideIndexFiltersAreDefault({ query: "dunk", category: "All", occasion: "All", verdict: "All" }), false);
    assert.equal(guideIndexResultLabel(5, 17), "Showing 5 of 17 guides");
    assert.deepEqual([...GUIDE_VERDICT_FILTERS], ["All", "Buy", "Wait", "Skip"]);
    assert.deepEqual(guideIndexVerdictFilters(FIXTURES), ["All", "Buy", "Wait", "Skip"]);
    assert.deepEqual(
      guideIndexVerdictFilters(FIXTURES.filter((entry) => entry.verdict !== "Skip")),
      ["All", "Buy", "Wait"]
    );
    assert.deepEqual(
      guideIndexVerdictFilters(FIXTURES.filter((entry) => entry.verdict !== "Buy")),
      ["All", "Wait", "Skip"]
    );
  });

  it("filters Valentine gift guides by occasion and matches that label in search", () => {
    const cards = guideIndexCards(publishedWorthItPages());
    const valentine = cards.filter((card) => card.occasion === "Valentine's gifts");
    assert.equal(valentine.length, 3);
    assert.deepEqual(guideIndexOccasions(cards), ["Valentine's gifts"]);
    assert.equal(guideMatchesQuery(valentine[0]!, "valentine"), true);
    assert.deepEqual(
      filterGuideIndex(cards, {
        query: "",
        category: "All",
        occasion: "Valentine's gifts",
        verdict: "All",
      }).map((card) => card.slug),
      valentine.map((card) => card.slug)
    );
    assert.equal(
      filterGuideIndex(cards, {
        query: "",
        category: "All",
        occasion: "Valentine's gifts",
        verdict: "All",
      }).every((card) => card.occasion === "Valentine's gifts"),
      true
    );
  });

  it("derives unique category pills from the published entries", () => {
    assert.deepEqual(guideIndexCategories(FIXTURES), ["Bags", "Boots", "Home & Lifestyle", "Shoes"]);
    assert.deepEqual(
      guideIndexCategories([
        ...FIXTURES,
        { slug: "adidas-samba-og", itemName: "adidas Samba OG", category: "Shoes", verdict: "Buy" },
      ]),
      ["Bags", "Boots", "Home & Lifestyle", "Shoes"]
    );
  });

  it("maps only published worth-it and dupes guides onto index cards", () => {
    const worthIt = guideIndexCards(publishedWorthItPages());
    const dupes = guideIndexCards(publishedDupesPages());
    assert.equal(worthIt.length, publishedWorthItPages().length);
    assert.equal(dupes.length, publishedDupesPages().length);
    assert.equal(worthIt.length > 0, true);
    assert.equal(dupes.length > 0, true);
    assert.equal(guideIndexVerdictFilters(worthIt).includes("All"), true);
    assert.equal(
      guideIndexVerdictFilters(worthIt).every((verdict) => verdict === "All" || worthIt.some((card) => card.verdict === verdict)),
      true
    );
    assert.equal(
      guideIndexVerdictFilters(dupes).every((verdict) => verdict === "All" || dupes.some((card) => card.verdict === verdict)),
      true
    );

    for (const card of [...worthIt, ...dupes]) {
      assert.equal(card.href, seoPagePath({ type: card.href.startsWith("/dupes/") ? "dupes" : "worth-it", slug: card.slug }));
      assert.equal(card.heading.length > 0, true);
      assert.match(card.priceLabel, /Estimated price/);
    }

    for (const slug of ["black-satin-slip-dress", "white-leather-sneaker", "cream-wool-coat"]) {
      assert.equal(
        [...worthIt, ...dupes].some((card) => card.slug === slug),
        false,
        slug
      );
    }
  });

  it("keeps hub pages static, crawlable, and wired to the shared browser", () => {
    const worthItHub = source("src/app/worth-it/page.tsx");
    const dupesHub = source("src/app/dupes/page.tsx");
    const browser = source("src/components/guide-index-browser.tsx");
    const footer = source("src/components/site-footer.tsx");
    const scan = source("src/app/(app)/scan/scan-content.tsx");

    for (const file of [worthItHub, dupesHub]) {
      assert.match(file, /export const dynamic = "force-static"/);
      assert.match(file, /GuideIndexBrowser/);
      assert.match(file, /guideIndexCards/);
      assert.match(file, /ScanYourOwn/);
      assert.match(file, /GuideConversionCards/);
      assert.match(file, /IndexStructuredData/);
    }
    assert.match(worthItHub, /publishedWorthItPages/);
    assert.match(worthItHub, /worthItIndexStructuredData/);
    assert.match(dupesHub, /publishedGuides\("dupes"\)/);
    assert.match(dupesHub, /dupesIndexStructuredData/);

    assert.match(browser, /"use client"/);
    assert.match(browser, /Reset filters/);
    assert.match(browser, /guideIndexResultLabel/);
    assert.match(browser, /hidden=\{!matched/);
    assert.match(browser, /Filter by category/);
    assert.match(browser, /Filter by occasion/);
    assert.match(browser, /Filter by verdict/);
    assert.match(browser, /guideIndexOccasions/);
    assert.match(browser, /guideIndexVerdictFilters/);
    assert.equal(browser.includes("seo-pages"), false);
    assert.equal(browser.includes("GUIDE_VERDICT_FILTERS"), false);

    assert.match(footer, /href: "\/keep-or-return"/);
    assert.match(footer, /label: "Keep or return"/);
    const worthItAt = footer.indexOf('href: "/worth-it"');
    const dupesAt = footer.indexOf('href: "/dupes"');
    const keepAt = footer.indexOf('href: "/keep-or-return"');
    assert.equal(worthItAt >= 0 && dupesAt > worthItAt && keepAt > dupesAt, true);

    assert.match(scan, /KEEP_OR_RETURN_PATH/);
    assert.match(scan, /from "@\/lib\/keep-or-return-routes"/);
    assert.equal(scan.includes('from "@/lib/keep-or-return"'), false);
    assert.match(scan, /Already bought it or got it as a gift\?/);
    assert.match(scan, /Try Keep or return/);
    assert.match(scan, /\\u00A0/);
    assert.match(scan, /whitespace-nowrap/);
    assert.match(scan, /scanIntent !== "return_check"/);
    const routes = source("src/lib/keep-or-return-routes.ts");
    assert.equal(routes.includes("seo-pages"), false);
    assert.equal(routes.includes("seo-pages.json"), false);
    assert.match(routes, /KEEP_OR_RETURN_PATH/);
    assert.equal(scan.includes("300"), false);
    assert.equal(/8\s+free\s+scans/i.test(scan), false);
    assert.equal(/8\s+scans/i.test(scan), false);
  });
});

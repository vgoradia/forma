import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import {
  RELATED_GUIDE_LIMIT,
  pairedSeoGuide,
  relatedReviewedGuides,
  reviewedPairedSeoGuide,
  seoGuidePairMap,
} from "@/lib/seo-guide-links";
import {
  getSeoPage,
  seoPagePath,
  seoPages,
  type SeoPageEntry,
  type SeoPageType,
  type SeoVerdict,
} from "@/lib/seo-pages";

const UNREVIEWED_SLUGS = ["black-satin-slip-dress", "cream-wool-coat", "white-leather-sneaker"] as const;

function source(relativePath: string): string {
  return readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

function guide(overrides: {
  slug: string;
  type: SeoPageType;
  itemName?: string;
  category?: string;
  reviewed?: boolean;
  verdict?: SeoVerdict;
}): SeoPageEntry {
  return {
    slug: overrides.slug,
    type: overrides.type,
    itemName: overrides.itemName ?? overrides.slug.replace(/-/g, " "),
    category: overrides.category ?? "Shoes",
    verdict: overrides.verdict ?? "Wait",
    reasoning: "A general example of how a guide reads when the only price on the page is an estimate.",
    priceEstimate: { low: 20, high: 40, currency: "USD", checkedOn: "2026-12-01", sources: [] },
    dupes:
      overrides.type === "dupes"
        ? [{ name: "A simpler option", estimatedPrice: 20, why: "Same shape with less material.", sources: [] }]
        : [],
    faqs: [
      { question: "Is this worth it?", answer: "Only if the store price is near the low end of the estimate." },
      { question: "Is the price live?", answer: "No. It is an estimate, not a live retailer price." },
      { question: "How do I check one item?", answer: "Scan a screenshot or paste the product link." },
    ],
    reviewed: overrides.reviewed ?? true,
  };
}

describe("seo guide pairing", () => {
  it("pairs reviewed worth-it and dupes guides from content, including irregular slugs", () => {
    const hoka = getSeoPage("worth-it", "hoka-clifton-11");
    const hokaDupes = getSeoPage("dupes", "hoka-clifton-11-dupes");
    assert.ok(hoka);
    assert.ok(hokaDupes);
    assert.equal(pairedSeoGuide(hoka)?.slug, "hoka-clifton-11-dupes");
    assert.equal(pairedSeoGuide(hokaDupes)?.slug, "hoka-clifton-11");
    assert.equal(reviewedPairedSeoGuide(hoka)?.slug, "hoka-clifton-11-dupes");

    const irregular = [
      ["lululemon-align-high-rise-pant", "lululemon-align-pant-dupes"],
      ["north-face-womens-1996-retro-nuptse", "north-face-1996-retro-nuptse-dupes"],
      ["birkenstock-boston-soft-footbed", "birkenstock-boston-clog-dupes"],
      ["longchamp-le-pliage-original-tote", "longchamp-le-pliage-tote-dupes"],
      ["stanley-quencher-h2-0-flowstate-tumbler", "stanley-quencher-dupes"],
      ["patagonia-better-sweater-fleece-jacket", "patagonia-better-sweater-dupes"],
    ] as const;

    for (const [worthItSlug, dupesSlug] of irregular) {
      const worthIt = getSeoPage("worth-it", worthItSlug);
      const dupes = getSeoPage("dupes", dupesSlug);
      assert.ok(worthIt, worthItSlug);
      assert.ok(dupes, dupesSlug);
      assert.equal(pairedSeoGuide(worthIt)?.slug, dupesSlug, worthItSlug);
      assert.equal(pairedSeoGuide(dupes)?.slug, worthItSlug, dupesSlug);
    }

    const pairs = seoGuidePairMap();
    for (const page of seoPages.filter((entry) => entry.reviewed)) {
      const pair = pairs.get(`${page.type}:${page.slug}`);
      if (!pair) continue;
      assert.equal(pair.reviewed, true, page.slug);
      assert.equal(pairs.get(`${pair.type}:${pair.slug}`)?.slug, page.slug, page.slug);
    }
  });

  it("does not treat an unreviewed pair as a public link target", () => {
    const dress = getSeoPage("worth-it", "black-satin-slip-dress");
    const sneaker = getSeoPage("worth-it", "white-leather-sneaker");
    const coat = getSeoPage("dupes", "cream-wool-coat");
    assert.ok(dress);
    assert.ok(sneaker);
    assert.ok(coat);
    assert.equal(reviewedPairedSeoGuide(dress), undefined);
    assert.equal(reviewedPairedSeoGuide(sneaker), undefined);
    assert.equal(reviewedPairedSeoGuide(coat), undefined);

    const pages = [
      guide({ slug: "sample-boot", type: "worth-it", itemName: "sample boot", reviewed: true }),
      guide({ slug: "sample-boot-dupes", type: "dupes", itemName: "sample boot", reviewed: false }),
    ];
    assert.equal(pairedSeoGuide(pages[0]!, pages)?.slug, "sample-boot-dupes");
    assert.equal(reviewedPairedSeoGuide(pages[0]!, pages), undefined);
  });

  it("pairs new reviewed entries from slug convention or overlapping names", () => {
    const pages = [
      guide({ slug: "new-trail-shoe", type: "worth-it", itemName: "New Trail Shoe", category: "Shoes" }),
      guide({ slug: "new-trail-shoe-dupes", type: "dupes", itemName: "New Trail Shoe", category: "Shoes" }),
      guide({
        slug: "brand-city-tote-large",
        type: "worth-it",
        itemName: "Brand City Tote Large",
        category: "Bags",
      }),
      guide({ slug: "brand-city-tote-dupes", type: "dupes", itemName: "Brand City Tote", category: "Bags" }),
    ];
    assert.equal(pairedSeoGuide(pages[0]!, pages)?.slug, "new-trail-shoe-dupes");
    assert.equal(pairedSeoGuide(pages[2]!, pages)?.slug, "brand-city-tote-dupes");
    assert.equal(pairedSeoGuide(pages[3]!, pages)?.slug, "brand-city-tote-large");
  });
});

describe("related reviewed guides", () => {
  it("never includes itself or unreviewed placeholders", () => {
    for (const page of seoPages) {
      const related = relatedReviewedGuides(page);
      assert.equal(
        related.some((guideEntry) => guideEntry.slug === page.slug && guideEntry.type === page.type),
        false,
        page.slug
      );
      for (const slug of UNREVIEWED_SLUGS) {
        assert.equal(
          related.some((guideEntry) => guideEntry.slug === slug),
          false,
          `${page.slug} -> ${slug}`
        );
      }
      for (const relatedGuide of related) {
        assert.equal(relatedGuide.reviewed, true, relatedGuide.slug);
      }
    }
  });

  it("prefers the same category, then fills from other reviewed guides", () => {
    const current = guide({ slug: "current-shoe", type: "worth-it", category: "Shoes", itemName: "Current shoe" });
    const pages = [
      current,
      guide({ slug: "alpha-shoe", type: "worth-it", category: "Shoes", itemName: "Alpha shoe" }),
      guide({ slug: "beta-shoe-dupes", type: "dupes", category: "Shoes", itemName: "Beta shoe" }),
      guide({ slug: "gamma-bag", type: "worth-it", category: "Bags", itemName: "Gamma bag" }),
      guide({ slug: "delta-coat", type: "worth-it", category: "Outerwear", itemName: "Delta coat" }),
      guide({ slug: "hidden-shoe", type: "worth-it", category: "Shoes", itemName: "Hidden shoe", reviewed: false }),
    ];
    const related = relatedReviewedGuides(current, pages);
    assert.deepEqual(
      related.map((entry) => entry.slug),
      ["alpha-shoe", "beta-shoe-dupes", "delta-coat", "gamma-bag"]
    );
    assert.equal(related.length, RELATED_GUIDE_LIMIT);
    assert.equal(
      related.slice(0, 2).every((entry) => entry.category === "Shoes"),
      true
    );
  });

  it("is deterministic and stable across repeated calls", () => {
    const hoka = getSeoPage("worth-it", "hoka-clifton-11");
    assert.ok(hoka);
    const first = relatedReviewedGuides(hoka).map((entry) => seoPagePath(entry));
    const second = relatedReviewedGuides(hoka).map((entry) => seoPagePath(entry));
    assert.deepEqual(first, second);
    assert.equal(first.length, RELATED_GUIDE_LIMIT);
    assert.equal(new Set(first).size, first.length);
    assert.equal(first.includes("/worth-it/hoka-clifton-11"), false);
    assert.equal(first.includes("/dupes/hoka-clifton-11-dupes"), false);

    const shoes = relatedReviewedGuides(hoka);
    const firstOther = shoes.findIndex((entry) => entry.category !== hoka.category);
    if (firstOther !== -1) {
      assert.equal(
        shoes.slice(0, firstOther).every((entry) => entry.category === hoka.category),
        true
      );
    }
    const relatedPairs = shoes.map((entry) => {
      const pair = pairedSeoGuide(entry);
      return pair ? [entry.slug, pair.slug].sort().join("|") : entry.slug;
    });
    assert.equal(new Set(relatedPairs).size, relatedPairs.length);
  });

  it("keeps pairing and related helpers off the scan client bundle", () => {
    const scan = source("src/app/(app)/scan/scan-content.tsx");
    const landing = source("src/components/seo-landing-page.tsx");
    const helpers = source("src/lib/seo-guide-links.ts");
    assert.equal(scan.includes("seo-pages"), false);
    assert.equal(scan.includes("seo-pages.json"), false);
    assert.equal(scan.includes("seo-guide-links"), false);
    assert.equal(landing.includes('"use client"'), false);
    assert.equal(helpers.includes('"use client"'), false);
    assert.equal(helpers.includes("seo-pages.json"), false);
    assert.match(landing, /reviewedPairedSeoGuide/);
    assert.match(landing, /relatedReviewedGuides/);
    assert.match(landing, /Related guides/);
  });
});

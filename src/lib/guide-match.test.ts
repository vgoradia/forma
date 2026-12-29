import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { publishedWorthItPages, seoPages } from "./seo-pages";
import { matchReviewedGuideFromScan, matchReviewedWorthItGuide } from "./guide-match";
import { listingConflictsOnModel, namesLookLikeSameProduct } from "./product-match";
import { findBestShoppingImage, scoreListingTitle } from "./serper";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("reviewed guide matching", () => {
  it("matches Oura Ring 5 and keeps Ring 4 distinct", () => {
    const ring5 = matchReviewedWorthItGuide("Oura Ring 5");
    assert.equal(ring5?.guide.slug, "oura-ring-5");
    assert.equal(ring5?.guide.verdict, "Wait");
    assert.equal(ring5?.guide.reviewed, true);

    assert.equal(matchReviewedWorthItGuide("Oura Ring 4"), undefined);
    assert.equal(matchReviewedWorthItGuide("Oura Ring"), undefined);
    assert.equal(matchReviewedWorthItGuide("smart ring"), undefined);
    assert.equal(matchReviewedWorthItGuide("ultrahuman ring air"), undefined);
  });

  it("matches a guide URL and an identified product name", () => {
    assert.equal(
      matchReviewedWorthItGuide("https://ouraring.com/store/rings/oura-ring-5/silver")?.guide.slug,
      "oura-ring-5"
    );
    assert.equal(
      matchReviewedGuideFromScan({ brand: "Oura", name: "Ring 5", query: "Oura Ring 5" })?.guide.slug,
      "oura-ring-5"
    );
  });

  it("does not match unrelated products or unreviewed placeholders", () => {
    assert.equal(matchReviewedWorthItGuide("burgundy cowl neck slip dress"), undefined);
    assert.equal(matchReviewedWorthItGuide("black satin slip dress"), undefined);
    assert.equal(matchReviewedWorthItGuide("white leather sneaker"), undefined);
    assert.equal(matchReviewedWorthItGuide("cream wool coat"), undefined);
    assert.equal(matchReviewedWorthItGuide("HOKA Clifton 10"), undefined);
    assert.equal(matchReviewedWorthItGuide("Nike Dunk High"), undefined);

    for (const page of seoPages.filter((entry) => !entry.reviewed)) {
      assert.equal(matchReviewedWorthItGuide(page.itemName), undefined, page.slug);
    }
  });

  it("matches every reviewed worth-it item name to itself", () => {
    for (const page of publishedWorthItPages()) {
      assert.equal(matchReviewedWorthItGuide(page.itemName)?.guide.slug, page.slug, page.itemName);
    }
  });

  it("keeps guide matching off the scan client bundle", () => {
    const scan = source("src/app/(app)/scan/scan-content.tsx");
    const detail = source("src/components/analysis-detail.tsx");
    const sanitize = source("src/lib/scan-validation.ts");
    assert.equal(scan.includes("seo-pages"), false);
    assert.equal(scan.includes("guide-scan"), false);
    assert.equal(scan.includes("guide-match"), false);
    assert.equal(detail.includes("seo-pages"), false);
    assert.equal(detail.includes("guide-scan"), false);
    assert.equal(sanitize.includes("seo-pages"), false);
    assert.equal(sanitize.includes("guide-scan"), false);
  });
});

describe("model-aware listing match", () => {
  const ring5 = { brand: "Oura", name: "Ring 5", colors: ["Silver"], category: "Wearables" };

  it("scores Ring 5 above Ring 4 and treats the models as a conflict", () => {
    const five = scoreListingTitle("Oura Ring 5 Silver", ring5, "Oura Ring 5");
    const four = scoreListingTitle("Oura Ring 4 Silver", ring5, "Oura Ring 5");
    assert.equal(five > four, true);
    assert.equal(listingConflictsOnModel("Oura Ring 4 Silver", ring5, "Oura Ring 5"), true);
    assert.equal(listingConflictsOnModel("Oura Ring 5 Silver", ring5, "Oura Ring 5"), false);
    assert.equal(namesLookLikeSameProduct("Oura", "Ring 5", "Oura", "Ring 4"), false);
  });

  it("does not take the first shopping image when it belongs to another product", () => {
    const image = findBestShoppingImage(
      [
        { title: "Phone case for Pixel", imageUrl: "https://example.com/wrong.jpg" },
        { title: "Oura Ring 5 Silver", imageUrl: "https://example.com/oura.jpg" },
      ],
      ring5,
      "Oura Ring 5"
    );
    assert.equal(image, "https://example.com/oura.jpg");
  });
});

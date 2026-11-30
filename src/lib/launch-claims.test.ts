import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { generateMockAnalysis } from "./mock-analysis";
import { FORMA_PLUS_PERKS } from "./plus-perks";
import { publicReviewSignal } from "./review-signal";
import { FREE_SCANS_PER_MONTH, GUEST_SCANS_PER_MONTH } from "./scan-quota";
import {
  SAMPLE_ALT_PHOTO_ID,
  SAMPLE_DRESS_PRODUCT,
  SAMPLE_HERO_PHOTO_ID,
  sampleVerdictPreview,
} from "./sample-verdict";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

const PUBLIC_COPY = [
  "src/app/page.tsx",
  "src/app/about/page.tsx",
  "src/app/layout.tsx",
  "src/app/(app)/scan/page.tsx",
  "src/app/(app)/scan/scan-content.tsx",
  "src/app/onboarding/page.tsx",
  "src/lib/demo-data.ts",
  "src/components/analysis-detail.tsx",
  "src/components/forma-plus-cta.tsx",
  "src/components/scan-quota-banner.tsx",
  "src/components/shared-verdict-view.tsx",
];

describe("launch claims", () => {
  it("keeps the published scan caps", () => {
    assert.equal(GUEST_SCANS_PER_MONTH, 3);
    assert.equal(FREE_SCANS_PER_MONTH, 8);
  });

  it("makes the public sample a red ball gown that matches its photo", () => {
    const analysis = generateMockAnalysis("dress");
    const preview = sampleVerdictPreview();

    assert.equal(analysis.identifiedProduct.name, "Red Satin Ball Gown");
    assert.equal(analysis.identifiedProduct.brand, "");
    assert.match(analysis.identifiedProduct.description, /bright red satin ball gown/i);
    assert.equal(/burgundy|cowl|reformation|juliette/i.test(analysis.identifiedProduct.description), false);
    assert.match(analysis.identifiedProduct.imageUrl ?? "", new RegExp(SAMPLE_HERO_PHOTO_ID));
    assert.equal(analysis.identifiedProduct.confidence, SAMPLE_DRESS_PRODUCT.confidence);

    assert.equal(analysis.prices.length, 3);
    assert.deepEqual(
      analysis.prices.map((price) => [price.retailer, price.price]),
      [
        ["ASOS", 148],
        ["Revolve", 189],
        ["Bloomingdale's", 210],
      ]
    );
    assert.equal(analysis.prices.every((price) => price.estimated === true && price.priceVerified === false), true);
    assert.equal(analysis.lowestPrice.retailer, "ASOS");
    assert.equal(analysis.lowestPrice.price, 148);
    assert.equal(analysis.lowestPrice.estimated, true);

    assert.equal(analysis.alternatives.length, 1);
    assert.equal(analysis.alternatives[0]?.name, "Off-Shoulder Evening Gown");
    assert.match(analysis.alternatives[0]?.imageUrl ?? "", new RegExp(SAMPLE_ALT_PHOTO_ID));
    assert.equal(analysis.alternatives[0]?.estimated, true);
    assert.equal(analysis.secondhand.platforms.every((platform) => platform.estimated === true), true);

    assert.equal(analysis.reviewSummary.overallRating, 0);
    assert.equal(analysis.reviewSummary.totalReviews, 0);
    assert.match(analysis.reviewSummary.summary, /not a verified retailer rating/i);
    assert.equal(/\d(?:\.\d+)?\s+from\s+\d[\d,]*\s+reviews/i.test(analysis.reviewSummary.summary), false);

    assert.equal(preview.title, analysis.identifiedProduct.name);
    assert.equal(preview.price, analysis.lowestPrice.price);
    assert.equal(preview.retailer, analysis.lowestPrice.retailer);
    assert.match(preview.imageUrl, new RegExp(SAMPLE_HERO_PHOTO_ID));
    assert.equal(preview.footnote.includes("18"), false);
    assert.equal(preview.footnote.includes("dupe"), false);
  });

  it("does not present a model review count as a verified rating", () => {
    const signal = publicReviewSignal({
      overallRating: 4.3,
      totalReviews: 847,
      summary: "Shoppers mention the drape.",
      pros: ["Drape"],
      cons: ["Care"],
    });
    const text = JSON.stringify(signal);
    assert.equal(text.includes("4.3"), false);
    assert.equal(text.includes("847"), false);
    assert.equal(text.includes("from"), false);
    assert.match(signal.note, /Not a verified retailer rating or review count/);
    assert.equal(signal.summary, "Shoppers mention the drape.");
    assert.deepEqual(signal.pros, ["Drape"]);
  });

  it("lists only Plus perks the product delivers beyond the free scan", () => {
    assert.deepEqual([...FORMA_PLUS_PERKS], ["Unlimited scans (fair use)", "Cancel anytime"]);
    const cta = source("src/components/forma-plus-cta.tsx");
    assert.equal(cta.includes("Dupes and alternatives"), false);
    assert.equal(cta.includes("Saved verdicts across devices"), false);
    assert.equal(cta.includes("keeps your verdicts"), false);
    assert.match(source("src/components/scan-quota-banner.tsx"), /getFormaPlusPriceLabel/);
    assert.match(source("src/components/scan-quota-banner.tsx"), /Go unlimited with Forma Plus/);
    assert.match(source("src/app/(app)/profile/page.tsx"), /<FormaPlusBanner/);
    assert.equal(source("src/app/(app)/profile/page.tsx").includes("Add in Forma Plus"), false);
  });

  it("drops the unverified speed and retailer-count claims from public pages", () => {
    const forbidden = [
      /under 20 seconds/i,
      /10[–-]20/,
      /18\+?\s*retailers/i,
      /retailers compared/i,
      /Reformation Juliette/i,
      /Silk Slip Midi/i,
      /\$178/,
      /4 dupes/i,
      /from \{analysis\.reviewSummary\.totalReviews/,
      /from \{verdict\.reviews\.totalReviews/,
    ];

    for (const file of PUBLIC_COPY) {
      const text = source(file);
      for (const pattern of forbidden) {
        assert.equal(pattern.test(text), false, `${file} still matches ${pattern}`);
      }
    }

    assert.match(source("src/app/page.tsx"), /sampleVerdictPreview/);
    assert.match(source("src/components/analysis-detail.tsx"), /Sample verdict/);
    assert.match(source("src/components/analysis-detail.tsx"), /publicReviewSignal/);
    assert.match(source("src/components/shared-verdict-view.tsx"), /publicReviewSignal/);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { generateMockAnalysis } from "./mock-analysis";
import {
  applyReviewedGuideAfterEnrichment,
  applyReviewedGuideBeforeEnrichment,
  guideBriefForInput,
} from "./guide-scan";
import { sanitizeProductAnalysis } from "./scan-validation";
import { toSharedVerdict } from "./shared-verdict";
import type { ProductAnalysis } from "./types";

function buyOura(): ProductAnalysis {
  const analysis = generateMockAnalysis("blazer");
  analysis.identifiedProduct = {
    ...analysis.identifiedProduct,
    brand: "Oura",
    name: "Ring 5",
    category: "Wearables",
    estimatedRetailPrice: 399,
  };
  analysis.lowestPrice = { ...analysis.lowestPrice, retailer: "Oura", price: 399, priceVerified: false };
  analysis.verdict = {
    recommendation: "buy",
    headline: "Buy the Oura Ring 5 now",
    reasoning: "Strong health tracking makes this worth buying today.",
    worthItScore: 8.4,
  };
  analysis.alternatives = [
    {
      name: "Watch",
      brand: "Unknown",
      price: 199,
      imageUrl: "https://example.com/wrong.jpg",
      url: "",
      matchScore: 40,
      reason: "Unrelated wearable",
      tier: "dupe",
    },
    {
      name: "Ring 5",
      brand: "Oura",
      price: 399,
      imageUrl: "",
      url: "",
      matchScore: 99,
      reason: "Same product",
      tier: "similar",
    },
    {
      name: "Galaxy Ring",
      brand: "Samsung",
      price: 450,
      imageUrl: "",
      url: "",
      matchScore: 70,
      reason: "Costs more",
      tier: "dupe",
    },
  ];
  return analysis;
}

describe("reviewed guide scan alignment", () => {
  it("turns a live Buy on Oura Ring 5 into the reviewed Wait and uses guide alternatives", () => {
    const input = { type: "text" as const, query: "Oura Ring 5" };
    const before = applyReviewedGuideBeforeEnrichment(buyOura(), input);
    const after = sanitizeProductAnalysis(applyReviewedGuideAfterEnrichment(before, input));

    assert.equal(after.verdict.recommendation, "wait");
    assert.match(after.verdict.reasoning, /membership|Ring 4|Ultrahuman|\$399/i);
    assert.equal(after.identifiedProduct.name.toLowerCase().includes("ring 5"), true);
    assert.equal(
      after.alternatives.some((alt) => /ring 4/i.test(`${alt.brand} ${alt.name}`)),
      true
    );
    assert.equal(
      after.alternatives.some((alt) => /ultrahuman/i.test(`${alt.brand} ${alt.name}`)),
      true
    );
    for (const alt of after.alternatives) {
      if (alt.tier === "dupe") assert.equal(alt.price < after.lowestPrice.price, true);
      assert.equal(/ring 5/i.test(alt.name) && /oura/i.test(alt.brand), false);
    }

    const shared = toSharedVerdict(after);
    assert.ok(shared);
    assert.equal(shared.verdict.recommendation, "wait");
  });

  it("rewrites a mismatched mock identity when the shopper asked for a reviewed product", () => {
    const input = { type: "text" as const, query: "Oura Ring 5" };
    const aligned = applyReviewedGuideAfterEnrichment(
      applyReviewedGuideBeforeEnrichment(generateMockAnalysis("Oura Ring 5"), input),
      input
    );
    assert.equal(aligned.verdict.recommendation, "wait");
    assert.match(`${aligned.identifiedProduct.brand} ${aligned.identifiedProduct.name}`, /Oura Ring 5/i);
    assert.deepEqual(aligned.identifiedProduct.colors, []);
    assert.equal(aligned.identifiedProduct.imageUrl, undefined);
  });

  it("explains a justified Buy when a verified listing is well below the guide range", () => {
    const input = { type: "text" as const, query: "Oura Ring 5" };
    const analysis = buyOura();
    analysis.lowestPrice = {
      ...analysis.lowestPrice,
      price: 299,
      priceVerified: true,
    };
    const aligned = applyReviewedGuideAfterEnrichment(
      applyReviewedGuideBeforeEnrichment(analysis, input),
      input
    );
    assert.equal(aligned.verdict.recommendation, "buy");
    assert.match(aligned.verdict.reasoning, /different price|listing/i);
    assert.match(aligned.verdict.reasoning, /\$299/);
  });

  it("does not apply a Ring 5 guide to Ring 4 or an unrelated product", () => {
    const ring4 = buyOura();
    ring4.identifiedProduct = { ...ring4.identifiedProduct, name: "Ring 4" };
    const aligned4 = applyReviewedGuideAfterEnrichment(ring4, { type: "text", query: "Oura Ring 4" });
    assert.equal(aligned4.verdict.recommendation, "buy");

    const dress = generateMockAnalysis("dress");
    const alignedDress = applyReviewedGuideAfterEnrichment(dress, {
      type: "text",
      query: "burgundy dress",
    });
    assert.equal(alignedDress.verdict.recommendation, dress.verdict.recommendation);
  });

  it("keeps keep-or-return recommendations while still using guide alternatives", () => {
    const input = { type: "text" as const, query: "Oura Ring 5", intent: "return_check" as const };
    const analysis = buyOura();
    analysis.intent = "return_check";
    analysis.verdict = {
      recommendation: "keep",
      headline: "Worth keeping if you already wear it daily",
      reasoning: "The ring still earns its keep if you use the membership.",
      worthItScore: 7,
    };
    const aligned = applyReviewedGuideAfterEnrichment(
      applyReviewedGuideBeforeEnrichment(analysis, input),
      input
    );
    assert.equal(aligned.verdict.recommendation, "keep");
    assert.equal(
      aligned.alternatives.some((alt) => /ultrahuman|ring 4/i.test(`${alt.brand} ${alt.name}`)),
      true
    );
  });

  it("adds a reviewed brief only for text or link scans of covered products", () => {
    const brief = guideBriefForInput({ type: "text", query: "Oura Ring 5" });
    assert.ok(brief);
    assert.match(brief!, /Reviewed verdict: Wait/);
    assert.match(brief!, /\$399/);
    assert.equal(guideBriefForInput({ type: "text", query: "Oura Ring 4" }), undefined);
    assert.equal(
      guideBriefForInput({ type: "image", base64: "abc", mimeType: "image/jpeg" }),
      undefined
    );
    assert.equal(guideBriefForInput({ type: "text", query: "black satin slip dress" }), undefined);
  });
});

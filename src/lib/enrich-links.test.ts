import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { generateMockAnalysis } from "./mock-analysis";
import * as serper from "./serper";
import { enrichAnalysisLinks } from "./enrich-links";

const PDP = "https://www.amazon.com/dp/B00TESTITEM";
const IMAGE = "https://example.com/product.jpg";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("enrichAnalysisLinks", () => {
  it("keeps enrichment inside a 32s budget", () => {
    const source = readFileSync(new URL("./enrich-links.ts", import.meta.url), "utf8");
    expect(source).toMatch(/ENRICH_TIMEOUT_MS = 32_000/);
  });

  it("links prices and alternatives concurrently and keeps the analysis shape", async () => {
    vi.spyOn(serper, "getSerperApiKey").mockReturnValue("test-key");
    vi.spyOn(serper, "findImageForQuery").mockResolvedValue(IMAGE);
    vi.spyOn(serper, "findRetailerLinkViaWebSearch").mockResolvedValue(null);
    vi.spyOn(serper, "findProductLinkViaWebSearch").mockResolvedValue(null);

    const started = Date.now();
    let lookupEnded = 0;
    let alternativeStarted = Number.POSITIVE_INFINITY;

    vi.spyOn(serper, "lookupProductListings").mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      lookupEnded = Date.now();
      return {
        query: "dress",
        items: [],
        withPrice: [
          {
            url: PDP,
            price: 70,
            title: "Burgundy dress",
            source: "Amazon",
            imageUrl: IMAGE,
          },
        ],
        relaxed: [],
        heroImage: IMAGE,
      };
    });

    vi.spyOn(serper, "findBestListing").mockImplementation(async () => {
      alternativeStarted = Math.min(alternativeStarted, Date.now());
      await new Promise((resolve) => setTimeout(resolve, 150));
      return {
        url: PDP,
        price: 42,
        title: "Alternative dress",
        source: "Amazon",
        imageUrl: IMAGE,
      };
    });

    const analysis = generateMockAnalysis("dress");
    const enriched = await enrichAnalysisLinks(analysis, { type: "text", query: "burgundy dress" });

    expect(alternativeStarted).toBeLessThan(lookupEnded);
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(enriched.identifiedProduct.name).toBe(analysis.identifiedProduct.name);
    expect(enriched.verdict.recommendation).toBe(analysis.verdict.recommendation);
    expect(enriched.lowestPrice.price).toBe(70);
    expect(enriched.lowestPrice.priceVerified).toBe(true);
    expect(enriched.alternatives.length).toBe(analysis.alternatives.length);
    expect(enriched.alternatives[0]?.price).toBe(42);
    expect(enriched.alternatives[0]?.url).toBe(PDP);
    expect(enriched.secondhand.platforms.length).toBe(analysis.secondhand.platforms.length);
    expect(enriched.prices.length).toBeGreaterThan(0);
  });

  it("keeps the model verdict when price search is down, and stays quiet when search simply has no hits", async () => {
    vi.spyOn(serper, "getSerperApiKey").mockReturnValue("test-key");
    vi.spyOn(serper, "findImageForQuery").mockResolvedValue(undefined);
    vi.spyOn(serper, "findRetailerLinkViaWebSearch").mockResolvedValue(null);
    vi.spyOn(serper, "findProductLinkViaWebSearch").mockResolvedValue(null);
    vi.spyOn(serper, "findBestListing").mockResolvedValue(null);
    vi.spyOn(serper, "lookupProductListings").mockResolvedValue({
      query: "dress",
      items: [],
      withPrice: [],
      relaxed: [],
      unavailable: true,
    });

    const down = generateMockAnalysis("dress");
    const enriched = await enrichAnalysisLinks(down, { type: "text", query: "dress" });
    expect(enriched.livePricesUnavailable).toBe(true);
    expect(enriched.identifiedProduct.name).toBe(down.identifiedProduct.name);
    expect(enriched.verdict.recommendation).toBe(down.verdict.recommendation);
    expect(enriched.alternatives.length).toBe(down.alternatives.length);
    expect(enriched.pricesVerified).not.toBe(true);
    expect(enriched.prices.every((price) => price.priceVerified !== true)).toBe(true);

    vi.spyOn(serper, "lookupProductListings").mockResolvedValue({
      query: "dress",
      items: [],
      withPrice: [],
      relaxed: [],
    });

    const empty = await enrichAnalysisLinks(generateMockAnalysis("dress"), { type: "text", query: "dress" });
    expect(empty.livePricesUnavailable).not.toBe(true);
    expect(empty.identifiedProduct.name.length).toBeGreaterThan(0);
  });
});

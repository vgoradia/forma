import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { extractCompletedJson, parseCompletedJson } from "./json-partial";
import { getDisplayImageSrc, toHttpsUrl } from "./image-proxy";
import { normalizeImageUrl } from "./serper";
import { createEarlyEnrichment } from "./early-enrich";
import * as serper from "./serper";
import { clearSerperCache, SERPER_TIMEOUT_MS } from "./serper";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearSerperCache();
});

describe("partial model JSON", () => {
  it("reads a value only after its brackets close", () => {
    const partial = '{"identifiedProduct":{"name":"Slip Dress","brand":"Reformation"';
    expect(extractCompletedJson(partial, "identifiedProduct")).toBeNull();

    const closed = `${partial}}`;
    expect(parseCompletedJson(closed, "identifiedProduct")).toEqual({
      name: "Slip Dress",
      brand: "Reformation",
    });
    expect(parseCompletedJson(`${closed},"verdict":{"headline":"Buy it"`, "verdict")).toBeUndefined();
  });
});

describe("https image urls", () => {
  it("upgrades http images before they are stored or proxied", () => {
    expect(toHttpsUrl("http://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(toHttpsUrl("//cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(normalizeImageUrl("http://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(normalizeImageUrl("//cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    const wrapped =
      "https://www.google.com/imgres?imgurl=http%3A%2F%2Fcdn.example.com%2Fa.jpg&imgrefurl=https%3A%2F%2Fshop.example.com";
    expect(normalizeImageUrl(wrapped)).toBe("https://cdn.example.com/a.jpg");
    const src = getDisplayImageSrc("http://cdn.example.com/a.jpg");
    expect(src.startsWith("/api/image?url=")).toBe(true);
    expect(src.includes("http%3A%2F%2F")).toBe(false);
    expect(decodeURIComponent(src.slice("/api/image?url=".length))).toBe("https://cdn.example.com/a.jpg");
  });
});

describe("early enrichment", () => {
  it("starts the product search when identification closes, before the verdict", () => {
    vi.spyOn(serper, "getSerperApiKey").mockReturnValue("test-key");
    const lookup = vi.spyOn(serper, "lookupProductListings").mockResolvedValue({
      query: "dress",
      items: [],
      withPrice: [],
      relaxed: [],
    });

    const early = createEarlyEnrichment({ type: "text", query: "burgundy dress" });
    const product =
      '{"identifiedProduct":{"name":"Slip Dress","brand":"Reformation","category":"Dresses","colors":["Burgundy"]';
    early.push(product);
    expect(lookup).not.toHaveBeenCalled();

    early.push(`${product}}`);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup.mock.calls[0]?.[3]).toBe("burgundy dress");

    early.push(`${product}},"verdict":{"headline":"Buy it"}}`);
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});

describe("serper latency guards", () => {
  it("caps each query and reuses an identical in-flight search", async () => {
    expect(SERPER_TIMEOUT_MS).toBeLessThanOrEqual(5_000);

    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return new Response(JSON.stringify({ shopping: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      })
    );

    const product = { brand: "Nike", name: "Air Force 1", colors: ["white"], category: "shoes" };
    await Promise.all([
      serper.lookupProductListings("key", product, "Nike", "white af1"),
      serper.lookupProductListings("key", product, "Nike", "white af1"),
    ]);
    expect(calls).toBe(1);
  });

  it("runs a retailer's site queries together", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 40));
        inFlight -= 1;
        return new Response(JSON.stringify({ organic: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      })
    );

    await serper.findRetailerLinkViaWebSearch(
      "key",
      "Nike",
      { brand: "Nike", name: "Air Force 1", colors: ["white"], category: "shoes" },
      "Air Force 1",
      "white af1"
    );
    expect(maxInFlight).toBeGreaterThan(1);
  });

  it("marks a shopping outage without rejecting the lookup", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("rate limit", { status: 429 }))
    );

    const result = await serper.lookupProductListings(
      "key",
      { brand: "Nike", name: "Air Force 1", colors: ["white"], category: "shoes" },
      "Nike",
      "white af1"
    );
    expect(result.unavailable).toBe(true);
    expect(result.items).toEqual([]);
  });
});

describe("image proxy failures", () => {
  it("returns a placeholder image instead of an empty error", async () => {
    vi.resetModules();
    vi.doMock("@/lib/safe-public-fetch", () => ({
      fetchPublicHttp: vi.fn(async () => {
        throw new Error("upstream down");
      }),
      UnsafeUrlError: class UnsafeUrlError extends Error {},
      ResponseTooLargeError: class ResponseTooLargeError extends Error {},
    }));

    const { GET } = await import("@/app/api/image/route");
    const response = await GET(
      new NextRequest(
        `https://www.shopwithforma.com/api/image?url=${encodeURIComponent("http://cdn.example.com/a.jpg")}`
      )
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("image/svg+xml");
    expect(response.headers.get("x-forma-image")).toBe("placeholder");
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.text()).resolves.toContain("<svg");
  });
});

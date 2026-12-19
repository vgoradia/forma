import assert from "node:assert/strict";
import { describe, it } from "vitest";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("includes the pricing page", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.includes("https://www.shopwithforma.com/pricing"), true);
  });

  it("includes the keep-or-return landing page", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.includes("https://www.shopwithforma.com/keep-or-return"), true);
  });
});

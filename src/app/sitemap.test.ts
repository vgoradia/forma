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

  it("includes the Batch 2 holiday and winter guides", () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const path of [
      "/dupes/ugg-classic-ultra-mini-dupes",
      "/dupes/longchamp-le-pliage-tote-dupes",
      "/worth-it/aritzia-super-puff",
      "/dupes/aritzia-super-puff-dupes",
      "/worth-it/stanley-quencher-h2-0-flowstate-tumbler",
      "/dupes/stanley-quencher-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });
});

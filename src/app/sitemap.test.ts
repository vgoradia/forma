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

  it("includes the Batch 3 gift and returns guides and lists 33 URLs", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 33);
    for (const path of [
      "/worth-it/patagonia-better-sweater-fleece-jacket",
      "/dupes/patagonia-better-sweater-dupes",
      "/worth-it/nike-dunk-low",
      "/dupes/nike-dunk-low-dupes",
      "/worth-it/lululemon-everywhere-belt-bag",
      "/dupes/lululemon-everywhere-belt-bag-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });
});

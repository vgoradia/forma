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

  it("includes the Batch 3 gift and returns guides", () => {
    const urls = sitemap().map((entry) => entry.url);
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

  it("includes the Batch 4 returns and gift-card guides", () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const path of [
      "/worth-it/alo-yoga-accolade-crewneck",
      "/dupes/alo-yoga-accolade-crewneck-dupes",
      "/worth-it/new-balance-9060",
      "/dupes/new-balance-9060-dupes",
      "/worth-it/coach-tabby-shoulder-bag-26",
      "/dupes/coach-tabby-shoulder-bag-26-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });

  it("includes the Batch 5 gift-card and winter guides and lists 45 URLs", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 45);
    for (const path of [
      "/worth-it/hoka-clifton-11",
      "/dupes/hoka-clifton-11-dupes",
      "/worth-it/dr-martens-1460-smooth-leather-boot",
      "/dupes/dr-martens-1460-smooth-leather-boot-dupes",
      "/worth-it/marc-jacobs-the-tote-bag-medium",
      "/dupes/marc-jacobs-the-tote-bag-medium-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });
});

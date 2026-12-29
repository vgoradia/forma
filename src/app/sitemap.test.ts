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

  it("includes the Batch 5 gift-card and winter guides", () => {
    const urls = sitemap().map((entry) => entry.url);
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

  it("includes the Batch 6 gift-card, return, and travel guides", () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const path of [
      "/worth-it/ugg-tasman-slipper",
      "/dupes/ugg-tasman-slipper-dupes",
      "/worth-it/lululemon-define-jacket",
      "/dupes/lululemon-define-jacket-dupes",
      "/worth-it/beis-the-weekender",
      "/dupes/beis-the-weekender-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });

  it("includes the Batch 7 January fitness, sale, and wardrobe guides", () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const path of [
      "/worth-it/on-cloudmonster",
      "/dupes/on-cloudmonster-dupes",
      "/worth-it/levis-501-original-jeans",
      "/dupes/levis-501-original-jeans-dupes",
      "/worth-it/aritzia-effortless-pant",
      "/dupes/aritzia-effortless-pant-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });

  it("includes the Batch 8 January hydration, hair-tool, and health-ring guides and lists 69 URLs", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const path of [
      "/worth-it/owala-freesip-24oz-stainless-steel",
      "/dupes/owala-freesip-24oz-stainless-steel-dupes",
      "/worth-it/dyson-airwrap-id-multi-styler",
      "/dupes/dyson-airwrap-id-multi-styler-dupes",
      "/worth-it/oura-ring-5",
      "/dupes/oura-ring-5-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });

  it("includes the Batch 9 Valentine gift guides and lists 69 URLs", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const path of [
      "/worth-it/ysl-libre-eau-de-parfum",
      "/dupes/ysl-libre-eau-de-parfum-dupes",
      "/worth-it/cartier-love-bracelet-classic",
      "/dupes/cartier-love-bracelet-classic-dupes",
      "/worth-it/sol-de-janeiro-brazilian-bum-bum-cream",
      "/dupes/sol-de-janeiro-brazilian-bum-bum-cream-dupes",
    ]) {
      assert.equal(urls.includes(`https://www.shopwithforma.com${path}`), true, path);
    }
  });
});

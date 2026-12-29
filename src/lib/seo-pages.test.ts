import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import type { Metadata } from "next";
import DupesGuidePage, {
  generateMetadata as dupesMetadata,
  generateStaticParams as dupesParams,
} from "@/app/dupes/[slug]/page";
import DupesIndexPage, { metadata as dupesIndex } from "@/app/dupes/page";
import sitemap, { buildSitemap } from "@/app/sitemap";
import WorthItGuidePage, {
  generateMetadata as worthItMetadata,
  generateStaticParams as worthItParams,
} from "@/app/worth-it/[slug]/page";
import WorthItIndexPage, { metadata as worthItIndex } from "@/app/worth-it/page";
import { absoluteUrl } from "@/lib/seo";
import {
  getSeoPage,
  guidesForDeploy,
  indexableSeoSitemapEntries,
  isGuideServed,
  isSeoIndexServed,
  jsonLdIssues,
  parseSeoPages,
  formatCheckedOn,
  formatPriceSources,
  priceEstimateSentence,
  dupesIndexStructuredData,
  publishedDupesPages,
  publishedGuides,
  publishedWorthItPages,
  seoBreadcrumbLabel,
  seoPageDescription,
  seoPageHeading,
  seoPageMetadata,
  seoPageOgAlt,
  seoPagePath,
  seoPageShareImage,
  seoPageStructuredData,
  seoPageTitle,
  seoPages,
  seoRobots,
  seoScanPath,
  serializeJsonLd,
  staticParamsFor,
  worthItIndexIsIndexable,
  worthItIndexMetadata,
  worthItIndexStructuredData,
  type SeoPageEntry,
} from "@/lib/seo-pages";

const STATIC_PATHS = [
  "/",
  "/scan",
  "/keep-or-return",
  "/pricing",
  "/about",
  "/analysis/demo",
  "/privacy",
  "/terms",
  "/affiliate-disclosure",
];

const BATCH_2_GUIDES = [
  { type: "dupes", slug: "ugg-classic-ultra-mini-dupes" },
  { type: "dupes", slug: "longchamp-le-pliage-tote-dupes" },
  { type: "worth-it", slug: "aritzia-super-puff" },
  { type: "dupes", slug: "aritzia-super-puff-dupes" },
  { type: "worth-it", slug: "stanley-quencher-h2-0-flowstate-tumbler" },
  { type: "dupes", slug: "stanley-quencher-dupes" },
] as const;

const BATCH_3_GUIDES = [
  { type: "worth-it", slug: "patagonia-better-sweater-fleece-jacket" },
  { type: "dupes", slug: "patagonia-better-sweater-dupes" },
  { type: "worth-it", slug: "nike-dunk-low" },
  { type: "dupes", slug: "nike-dunk-low-dupes" },
  { type: "worth-it", slug: "lululemon-everywhere-belt-bag" },
  { type: "dupes", slug: "lululemon-everywhere-belt-bag-dupes" },
] as const;

const BATCH_4_GUIDES = [
  { type: "worth-it", slug: "alo-yoga-accolade-crewneck" },
  { type: "dupes", slug: "alo-yoga-accolade-crewneck-dupes" },
  { type: "worth-it", slug: "new-balance-9060" },
  { type: "dupes", slug: "new-balance-9060-dupes" },
  { type: "worth-it", slug: "coach-tabby-shoulder-bag-26" },
  { type: "dupes", slug: "coach-tabby-shoulder-bag-26-dupes" },
] as const;

const BATCH_5_GUIDES = [
  { type: "worth-it", slug: "hoka-clifton-11" },
  { type: "dupes", slug: "hoka-clifton-11-dupes" },
  { type: "worth-it", slug: "dr-martens-1460-smooth-leather-boot" },
  { type: "dupes", slug: "dr-martens-1460-smooth-leather-boot-dupes" },
  { type: "worth-it", slug: "marc-jacobs-the-tote-bag-medium" },
  { type: "dupes", slug: "marc-jacobs-the-tote-bag-medium-dupes" },
] as const;

const BATCH_6_GUIDES = [
  { type: "worth-it", slug: "ugg-tasman-slipper" },
  { type: "dupes", slug: "ugg-tasman-slipper-dupes" },
  { type: "worth-it", slug: "lululemon-define-jacket" },
  { type: "dupes", slug: "lululemon-define-jacket-dupes" },
  { type: "worth-it", slug: "beis-the-weekender" },
  { type: "dupes", slug: "beis-the-weekender-dupes" },
] as const;

const BATCH_7_GUIDES = [
  { type: "worth-it", slug: "on-cloudmonster" },
  { type: "dupes", slug: "on-cloudmonster-dupes" },
  { type: "worth-it", slug: "levis-501-original-jeans" },
  { type: "dupes", slug: "levis-501-original-jeans-dupes" },
  { type: "worth-it", slug: "aritzia-effortless-pant" },
  { type: "dupes", slug: "aritzia-effortless-pant-dupes" },
] as const;

const BATCH_8_GUIDES = [
  { type: "worth-it", slug: "owala-freesip-24oz-stainless-steel" },
  { type: "dupes", slug: "owala-freesip-24oz-stainless-steel-dupes" },
  { type: "worth-it", slug: "dyson-airwrap-id-multi-styler" },
  { type: "dupes", slug: "dyson-airwrap-id-multi-styler-dupes" },
  { type: "worth-it", slug: "oura-ring-5" },
  { type: "dupes", slug: "oura-ring-5-dupes" },
] as const;

const BATCH_9_GUIDES = [
  { type: "worth-it", slug: "ysl-libre-eau-de-parfum" },
  { type: "dupes", slug: "ysl-libre-eau-de-parfum-dupes" },
  { type: "worth-it", slug: "cartier-love-bracelet-classic" },
  { type: "dupes", slug: "cartier-love-bracelet-classic-dupes" },
  { type: "worth-it", slug: "sol-de-janeiro-brazilian-bum-bum-cream" },
  { type: "dupes", slug: "sol-de-janeiro-brazilian-bum-bum-cream-dupes" },
] as const;

const FORBIDDEN_COPY = [
  /\b\d[\d,]*\s+reviews?\b/i,
  /\b\d[\d,]*\s+(users|shoppers|customers|people|downloads)\b/i,
  /\b(trusted by|as seen in)\b/i,
  /\bfree scans?\b/i,
  /\bguest scans?\b/i,
  /\bscan limit\b/i,
  /\b(nike|adidas|zara|h&m|skims|lululemon|amazon|reformation|gucci|chanel|aritzia|revolve|asos)\b/i,
  /\b300\b/,
  /aggregateRating|reviewCount|ratingValue/i,
];

function priceSources(low: number, high: number, checkedOn = "2026-12-01") {
  const prices = low === high ? [low] : [low, high];
  return prices.map((price, index) => ({
    retailer: "Example Store",
    url: `https://example.com/item-${index}`,
    checkedOn,
    price,
  }));
}

function validEntry(overrides: Record<string, unknown> = {}) {
  return {
    slug: "sample-item",
    type: "worth-it",
    itemName: "sample item",
    category: "Tops",
    verdict: "Wait",
    reasoning: "A general example of how a worth-it guide reads when the only price on the page is an estimate.",
    priceEstimate: { low: 20, high: 40, currency: "USD", checkedOn: "2026-12-01" },
    faqs: [
      { question: "Is the sample item worth it?", answer: "Only if the store price is near the low end of the estimate." },
      { question: "Is the price live?", answer: "No. It is an estimate, not a live retailer price." },
      { question: "How do I check one item?", answer: "Scan a screenshot or paste the product link." },
    ],
    ...overrides,
  };
}

function clonePages(reviewed: boolean | ((page: SeoPageEntry) => boolean)): SeoPageEntry[] {
  return seoPages.map((page) => ({
    ...page,
    reviewed: typeof reviewed === "function" ? reviewed(page) : reviewed,
    dupes: page.dupes.map((dupe) => ({ ...dupe })),
    faqs: page.faqs.map((faq) => ({ ...faq })),
    priceEstimate: { ...page.priceEstimate },
  }));
}

function firstShareImage(images: unknown): { url: string; alt: string } {
  const first = Array.isArray(images) ? images[0] : images;
  if (typeof first === "string") return { url: first, alt: "" };
  if (first && typeof first === "object" && "url" in first) {
    const image = first as { url: unknown; alt?: unknown };
    return {
      url: String(image.url),
      alt: typeof image.alt === "string" ? image.alt : "",
    };
  }
  return { url: "", alt: "" };
}

function imageUrl(metadata: Metadata): string {
  return firstShareImage(metadata.openGraph?.images).url;
}

describe("seo page slugs", () => {
  it("builds static params from the content file, split by guide type", () => {
    assert.deepEqual(worthItParams(), staticParamsFor("worth-it"));
    assert.deepEqual(dupesParams(), staticParamsFor("dupes"));
    assert.equal(staticParamsFor("worth-it").length > 0, true);
    assert.equal(staticParamsFor("dupes").length > 0, true);
    assert.ok(getSeoPage("worth-it", "black-satin-slip-dress"));
    assert.ok(getSeoPage("worth-it", "white-leather-sneaker"));
    assert.ok(getSeoPage("dupes", "cream-wool-coat"));
    assert.equal(getSeoPage("dupes", "black-satin-slip-dress"), undefined);
    assert.equal(getSeoPage("worth-it", "cream-wool-coat"), undefined);
    const worthItSlugs = new Set(staticParamsFor("worth-it").map((params) => params.slug));
    for (const params of staticParamsFor("dupes")) {
      assert.equal(worthItSlugs.has(params.slug), false);
    }
  });

  it("defaults reviewed to false and rejects a guide that cannot render", () => {
    assert.equal(parseSeoPages([validEntry()])[0]?.reviewed, false);
    assert.throws(() => parseSeoPages([validEntry({ faqs: validEntry().faqs.slice(0, 2) })]), /3 to 5/);
    assert.throws(() => parseSeoPages([validEntry({ faqs: [...validEntry().faqs, ...validEntry().faqs] })]), /3 to 5/);
    assert.throws(() => parseSeoPages([validEntry({ slug: "Black Dress" })]), /slug/);
    assert.throws(() => parseSeoPages([validEntry(), validEntry()]), /duplicate slug/);
    assert.throws(() => parseSeoPages([validEntry({ type: "dupes" })]), /at least one dupe/);
    assert.throws(
      () => parseSeoPages([validEntry({ priceEstimate: { low: 50, high: 10, currency: "USD", checkedOn: "2026-12-01" } })]),
      /cannot exceed/
    );
    assert.throws(() => parseSeoPages([validEntry({ reviewed: "yes" })]), /boolean/);
    assert.throws(() => parseSeoPages([validEntry({ reviewed: true })]), /price source/);
    assert.throws(
      () =>
        parseSeoPages([
          validEntry({
            reviewed: true,
            priceEstimate: {
              low: 20,
              high: 40,
              currency: "USD",
              checkedOn: "2026-12-01",
              sources: [
                {
                  retailer: "Example Store",
                  url: "http://example.com/item",
                  checkedOn: "2026-12-01",
                  price: 20,
                },
              ],
            },
          }),
        ]),
      /https/
    );
    assert.throws(
      () =>
        parseSeoPages([
          validEntry({
            reviewed: true,
            priceEstimate: {
              low: 20,
              high: 40,
              currency: "USD",
              checkedOn: "2026-12-01",
              sources: priceSources(20, 20),
            },
          }),
        ]),
      /highest source/
    );
    assert.throws(
      () =>
        parseSeoPages([
          validEntry({
            type: "dupes",
            reviewed: true,
            priceEstimate: {
              low: 30,
              high: 30,
              currency: "USD",
              checkedOn: "2026-12-01",
              sources: priceSources(30, 30),
            },
            dupes: [{ name: "A simpler coat", estimatedPrice: 30, why: "Same color with less cloth." }],
          }),
        ]),
      /needs a price source/
    );
    const reviewed = parseSeoPages([
      validEntry({
        reviewed: true,
        priceEstimate: {
          low: 20,
          high: 40,
          currency: "USD",
          checkedOn: "2026-12-01",
          sources: priceSources(20, 40),
        },
      }),
    ]);
    assert.equal(reviewed[0]?.reviewed, true);
    assert.equal(reviewed[0]?.priceEstimate.sources.length, 2);
    assert.throws(() => parseSeoPages([validEntry({ itemName: "<b>dress</b>" })]), /HTML/);
    assert.throws(
      () =>
        parseSeoPages([
          validEntry({ priceEstimate: { low: 20, high: 40, currency: "USD", checkedOn: "2026-02-31" } }),
        ]),
      /real date/
    );
  });
});

describe("reviewed gating", () => {
  it("noindexes a guide until it is reviewed, including the example pages", async () => {
    assert.equal(seoPages.length >= 2, true);
    assert.deepEqual(seoRobots(false), { index: false, follow: false });
    assert.deepEqual(seoRobots(true), { index: true, follow: true });

    for (const slug of ["black-satin-slip-dress", "white-leather-sneaker", "cream-wool-coat"]) {
      const entry = seoPages.find((page) => page.slug === slug);
      assert.ok(entry);
      assert.equal(entry.reviewed, false);
    }

    const dress = getSeoPage("worth-it", "black-satin-slip-dress");
    const coat = getSeoPage("dupes", "cream-wool-coat");
    assert.ok(dress);
    assert.ok(coat);
    assert.deepEqual((await worthItMetadata({ params: Promise.resolve({ slug: dress.slug }) })).robots, seoRobots(dress.reviewed));
    assert.deepEqual((await dupesMetadata({ params: Promise.resolve({ slug: coat.slug }) })).robots, seoRobots(coat.reviewed));
    assert.deepEqual((await worthItMetadata({ params: Promise.resolve({ slug: "not-a-guide" }) })).robots, {
      index: false,
      follow: false,
    });
    assert.deepEqual(worthItIndex.robots, seoRobots(worthItIndexIsIndexable()));
    assert.equal(
      publishedWorthItPages().some((page) => page.slug === "black-satin-slip-dress" || page.slug === "white-leather-sneaker"),
      false
    );

    const reviewedGuide = seoPageMetadata(clonePages(true)[0]!);
    assert.deepEqual(reviewedGuide.robots, { index: true, follow: true });
    assert.deepEqual(worthItIndexMetadata(clonePages((page) => page.type === "worth-it")).robots, {
      index: true,
      follow: true,
    });
    assert.deepEqual(worthItIndexMetadata(clonePages((page) => page.type === "dupes")).robots, {
      index: false,
      follow: false,
    });
  });

  it("keeps unreviewed guides out of the sitemap and adds them once reviewed", () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.deepEqual(urls, [
      ...STATIC_PATHS.map((page) => absoluteUrl(page)),
      ...indexableSeoSitemapEntries().map((entry) => entry.url),
    ]);
    for (const entry of seoPages) {
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), entry.reviewed);
    }
    assert.equal(urls.includes(absoluteUrl("/worth-it")), worthItIndexIsIndexable());
    assert.equal(urls.includes(absoluteUrl("/dupes")), publishedGuides("dupes").length > 0);

    const hidden = parseSeoPages([validEntry({ slug: "hidden-item", reviewed: false })]);
    assert.deepEqual(
      buildSitemap(hidden).map((entry) => entry.url),
      STATIC_PATHS.map((page) => absoluteUrl(page))
    );

    const reviewed = parseSeoPages([
      validEntry({
        slug: "alpha-item",
        reviewed: true,
        priceEstimate: {
          low: 20,
          high: 40,
          currency: "USD",
          checkedOn: "2026-12-01",
          sources: priceSources(20, 40),
        },
      }),
      validEntry({
        slug: "beta-coat",
        type: "dupes",
        reviewed: false,
        dupes: [{ name: "A simpler coat", estimatedPrice: 30, why: "Same color with less cloth." }],
      }),
      validEntry({
        slug: "gamma-item",
        reviewed: true,
        priceEstimate: {
          low: 25,
          high: 25,
          currency: "USD",
          checkedOn: "2026-12-01",
          sources: priceSources(25, 25),
        },
      }),
    ]);
    assert.deepEqual(buildSitemap(reviewed).map((entry) => entry.url).slice(STATIC_PATHS.length), [
      absoluteUrl("/worth-it"),
      absoluteUrl("/worth-it/alpha-item"),
      absoluteUrl("/worth-it/gamma-item"),
    ]);
  });
});

describe("production gating", () => {
  async function withVercelEnv(value: string | undefined, run: () => Promise<void> | void) {
    const previous = process.env.VERCEL_ENV;
    if (value === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = value;
    try {
      await run();
    } finally {
      if (previous === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = previous;
    }
  }

  function notFoundDigest(error: unknown): string {
    return typeof error === "object" && error && "digest" in error ? String(error.digest) : "";
  }

  it("does not generate or serve unreviewed guides when VERCEL_ENV is production", async () => {
    await withVercelEnv("production", async () => {
      const reviewed = seoPages.filter((page) => page.reviewed);
      assert.deepEqual(
        guidesForDeploy().map((page) => page.slug),
        reviewed.map((page) => page.slug)
      );
      assert.deepEqual(
        worthItParams().map((params) => params.slug),
        reviewed.filter((page) => page.type === "worth-it").map((page) => page.slug)
      );
      assert.deepEqual(
        dupesParams().map((params) => params.slug),
        reviewed.filter((page) => page.type === "dupes").map((page) => page.slug)
      );
      assert.equal(isSeoIndexServed("worth-it"), reviewed.some((page) => page.type === "worth-it"));
      assert.equal(isSeoIndexServed("dupes"), reviewed.some((page) => page.type === "dupes"));
      for (const entry of seoPages) {
        assert.equal(isGuideServed(entry), entry.reviewed);
      }

      const dress = await worthItMetadata({ params: Promise.resolve({ slug: "black-satin-slip-dress" }) });
      const coat = await dupesMetadata({ params: Promise.resolve({ slug: "cream-wool-coat" }) });
      assert.deepEqual(dress.robots, { index: false, follow: false });
      assert.equal(dress.description, undefined);
      assert.deepEqual(coat.robots, { index: false, follow: false });
      assert.equal(coat.description, undefined);

      const publishedWorthIt = reviewed.find((page) => page.type === "worth-it");
      const publishedDupes = reviewed.find((page) => page.type === "dupes");
      assert.ok(publishedWorthIt);
      assert.ok(publishedDupes);
      assert.deepEqual(
        (await worthItMetadata({ params: Promise.resolve({ slug: publishedWorthIt.slug }) })).robots,
        { index: true, follow: true }
      );
      assert.deepEqual(
        (await dupesMetadata({ params: Promise.resolve({ slug: publishedDupes.slug }) })).robots,
        { index: true, follow: true }
      );
      assert.ok(await WorthItGuidePage({ params: Promise.resolve({ slug: publishedWorthIt.slug }) }));
      assert.ok(await DupesGuidePage({ params: Promise.resolve({ slug: publishedDupes.slug }) }));
      assert.equal(typeof WorthItIndexPage(), "object");
      assert.equal(typeof DupesIndexPage(), "object");

      await assert.rejects(
        () => WorthItGuidePage({ params: Promise.resolve({ slug: "black-satin-slip-dress" }) }),
        (error: unknown) => notFoundDigest(error).includes("404")
      );
      await assert.rejects(
        () => DupesGuidePage({ params: Promise.resolve({ slug: "cream-wool-coat" }) }),
        (error: unknown) => notFoundDigest(error).includes("404")
      );

      const urls = sitemap().map((entry) => entry.url);
      for (const entry of seoPages) {
        assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), entry.reviewed);
      }
      assert.equal(urls.includes(absoluteUrl("/worth-it")), reviewed.some((page) => page.type === "worth-it"));
      assert.equal(urls.includes(absoluteUrl("/dupes")), reviewed.some((page) => page.type === "dupes"));
    });
  });

  it("keeps unreviewed guides available for review on preview and local builds", async () => {
    for (const value of ["preview", "development", undefined] as const) {
      await withVercelEnv(value, async () => {
        assert.deepEqual(
          worthItParams().map((params) => params.slug),
          seoPages.filter((page) => page.type === "worth-it").map((page) => page.slug)
        );
        assert.deepEqual(
          dupesParams().map((params) => params.slug),
          seoPages.filter((page) => page.type === "dupes").map((page) => page.slug)
        );
        assert.equal(isGuideServed(getSeoPage("worth-it", "black-satin-slip-dress")), true);
        assert.equal(isSeoIndexServed("worth-it"), true);
        assert.equal(isSeoIndexServed("dupes"), true);
        assert.equal(publishedWorthItPages().some((page) => page.slug === "black-satin-slip-dress"), false);
      });
    }

    const reviewed = clonePages((page) => page.slug === "cream-wool-coat");
    const production = { VERCEL_ENV: "production" };
    assert.deepEqual(
      guidesForDeploy(reviewed, production).map((page) => page.slug),
      ["cream-wool-coat"]
    );
    assert.equal(isGuideServed(reviewed.find((page) => page.slug === "cream-wool-coat"), production), true);
    assert.equal(isGuideServed(reviewed.find((page) => page.slug === "black-satin-slip-dress"), production), false);
    assert.equal(isSeoIndexServed("dupes", reviewed, production), true);
    assert.equal(isSeoIndexServed("worth-it", reviewed, production), false);
  });
});

describe("seo guide metadata and json-ld", () => {
  it("gives each guide a canonical url, a unique description, and item-specific share image alt text", () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const alts = new Set<string>();
    for (const entry of seoPages) {
      const metadata = seoPageMetadata(entry);
      titles.add(String(metadata.title));
      descriptions.add(String(metadata.description));
      assert.equal(metadata.title, seoPageTitle(entry));
      assert.equal(metadata.description, seoPageDescription(entry));
      assert.equal(metadata.alternates?.canonical, absoluteUrl(seoPagePath(entry)));
      assert.equal(metadata.openGraph?.url, absoluteUrl(seoPagePath(entry)));
      const ogImage = firstShareImage(metadata.openGraph?.images);
      const twitterImage = firstShareImage(metadata.twitter?.images);
      const expected = seoPageShareImage(entry);
      assert.equal(ogImage.url, expected.url);
      assert.equal(twitterImage.url, expected.url);
      assert.equal(ogImage.alt, seoPageOgAlt(entry));
      assert.equal(twitterImage.alt, seoPageOgAlt(entry));
      assert.equal(ogImage.alt.includes(entry.itemName), true, entry.slug);
      assert.equal(ogImage.alt.includes(entry.verdict), true, entry.slug);
      assert.match(ogImage.alt, entry.type === "worth-it" ? /worth-it guide/ : /dupes guide/);
      assert.equal(ogImage.alt === "Forma worth-it guide" || ogImage.alt === "Forma dupes guide", false);
      alts.add(ogImage.alt);
      assert.equal(imageUrl(metadata), expected.url);
      assert.match(String(metadata.description), /estimate/i);
      if (entry.priceEstimate.low === entry.priceEstimate.high) {
        assert.match(priceEstimateSentence(entry), /^Estimated price \$/);
        assert.equal(priceEstimateSentence(entry).includes("range"), false);
      } else {
        assert.match(priceEstimateSentence(entry), /Estimated price range/);
      }
      assert.equal(
        priceEstimateSentence(entry).includes(`checked ${formatCheckedOn(entry.priceEstimate.checkedOn)}`),
        true
      );
      assert.equal(seoScanPath(entry.slug), `/scan?utm_source=seo&utm_content=${entry.slug}`);
    }
    assert.equal(titles.size, seoPages.length);
    assert.equal(descriptions.size, seoPages.length);
    assert.equal(alts.size, seoPages.length);
    assert.equal(seoPageHeading(getSeoPage("worth-it", "black-satin-slip-dress")!), "Is the black satin slip dress worth it?");
    assert.equal(seoPageHeading(getSeoPage("dupes", "cream-wool-coat")!), "Cream wool coat dupes");
    assert.equal(seoScanPath("worth-it"), "/scan?utm_source=seo&utm_content=worth-it");
    assert.equal(
      seoScanPath("oura-ring-5", "Oura Ring 5"),
      "/scan?utm_source=seo&utm_content=oura-ring-5&mode=search&q=Oura+Ring+5"
    );
  });

  it("emits valid FAQ, breadcrumb, and product JSON-LD without review counts", () => {
    for (const entry of seoPages) {
      const data = seoPageStructuredData(entry);
      assert.deepEqual(jsonLdIssues(data), []);
      const serialized = serializeJsonLd(data);
      assert.equal(serialized.includes("<"), false);
      const parsed = JSON.parse(serialized) as ReturnType<typeof seoPageStructuredData>;
      assert.deepEqual(jsonLdIssues(parsed), []);

      const faq = parsed["@graph"].find((node) => node["@type"] === "FAQPage");
      const questions = faq?.mainEntity as Array<{ name: string; acceptedAnswer: { text: string } }>;
      assert.deepEqual(
        questions.map((question) => question.name),
        entry.faqs.map((faqItem) => faqItem.question)
      );
      assert.deepEqual(
        questions.map((question) => question.acceptedAnswer.text),
        entry.faqs.map((faqItem) => faqItem.answer)
      );

      const product = parsed["@graph"].find((node) => node["@type"] === "Product");
      const offers = product?.offers as { lowPrice: string; highPrice: string; description: string };
      assert.equal(product?.name, entry.itemName);
      assert.equal(product?.category, entry.category);
      assert.equal(offers.lowPrice, entry.priceEstimate.low.toFixed(2));
      assert.equal(offers.highPrice, entry.priceEstimate.high.toFixed(2));
      assert.match(offers.description, /estimate/i);
      if (entry.reviewed) {
        assert.match(offers.description, /Prices checked/);
        assert.equal(/aggregateRating|reviewCount|ratingValue/i.test(offers.description), false);
      }

      const crumbs = parsed["@graph"].find((node) => node["@type"] === "BreadcrumbList")?.itemListElement as Array<{
        name: string;
        item: string;
      }>;
      assert.equal(crumbs.length, 3);
      assert.equal(crumbs[0]?.name, "Forma");
      assert.equal(crumbs[1]?.name, entry.type === "worth-it" ? "Worth it" : "Dupes");
      assert.equal(crumbs[1]?.item, absoluteUrl(entry.type === "worth-it" ? "/worth-it" : "/dupes"));
      assert.equal(crumbs.at(-1)?.name, seoBreadcrumbLabel(entry));
      assert.equal(crumbs.at(-1)?.item, absoluteUrl(seoPagePath(entry)));
      assert.equal(/aggregateRating|reviewCount|ratingValue/i.test(serialized), false);
    }

    const hostile = serializeJsonLd({ text: "</script><script>alert(1)</script>" });
    assert.equal(hostile.includes("<"), false);
    assert.equal(JSON.parse(hostile).text, "</script><script>alert(1)</script>");

    const indexData = worthItIndexStructuredData();
    assert.equal(indexData["@context"], "https://schema.org");
    assert.equal(indexData["@graph"][0]?.["@type"], "BreadcrumbList");
    assert.deepEqual(jsonLdIssues(indexData), []);
  });

  it("lists published worth-it and dupes guides in ItemList JSON-LD", () => {
    function assertIndexItemList(
      data: ReturnType<typeof worthItIndexStructuredData>,
      published: ReturnType<typeof publishedWorthItPages>,
      indexPath: "/worth-it" | "/dupes"
    ) {
      assert.deepEqual(jsonLdIssues(data), []);
      const serialized = serializeJsonLd(data);
      assert.equal(/aggregateRating|reviewCount|ratingValue|ratingCount/i.test(serialized), false);

      const itemList = data["@graph"].find((node) => node["@type"] === "ItemList");
      assert.ok(itemList);
      assert.equal(itemList.numberOfItems, published.length);
      const items = itemList.itemListElement as Array<{ position: number; name: string; url: string }>;
      assert.equal(items.length, published.length);
      assert.deepEqual(
        items.map((item) => item.url),
        published.map((page) => absoluteUrl(seoPagePath(page)))
      );
      items.forEach((item, index) => {
        const page = published[index]!;
        assert.equal(item.position, index + 1);
        assert.equal(item.name, seoPageHeading(page));
        assert.equal(item.url, absoluteUrl(seoPagePath(page)));
      });
      for (const page of seoPages.filter((entry) => !entry.reviewed)) {
        assert.equal(
          items.some((item) => item.url === absoluteUrl(seoPagePath(page))),
          false,
          page.slug
        );
      }
      const crumbs = data["@graph"].find((node) => node["@type"] === "BreadcrumbList")?.itemListElement as Array<{
        item: string;
      }>;
      assert.equal(crumbs.at(-1)?.item, absoluteUrl(indexPath));
    }

    assertIndexItemList(worthItIndexStructuredData(), publishedWorthItPages(), "/worth-it");
    assertIndexItemList(dupesIndexStructuredData(), publishedDupesPages(), "/dupes");
    assert.deepEqual(dupesIndex.robots, seoRobots(publishedDupesPages().length > 0));
  });

  it("keeps example copy generic and labels every price as an estimate", () => {
    const file = readFileSync(path.join(process.cwd(), "content/seo-pages.json"), "utf8");
    const claimPatterns = FORBIDDEN_COPY.filter((pattern) => !/nike|adidas|zara/.test(pattern.source));
    const brandPattern = FORBIDDEN_COPY.find((pattern) => /nike|adidas|zara/.test(pattern.source));
    assert.ok(brandPattern);

    function copyOf(entries: readonly SeoPageEntry[]): string {
      return entries
        .flatMap((entry) => [
          seoPageTitle(entry),
          seoPageDescription(entry),
          priceEstimateSentence(entry),
          formatPriceSources(entry.priceEstimate.sources),
          entry.reasoning,
          entry.itemName,
          ...entry.faqs.flatMap((faq) => [faq.question, faq.answer]),
          ...entry.dupes.flatMap((dupe) => [
            dupe.name,
            dupe.why,
            String(dupe.estimatedPrice),
            formatPriceSources(dupe.sources),
          ]),
        ])
        .join("\n");
    }

    const examples = seoPages.filter((entry) => !entry.reviewed);
    const reviewed = seoPages.filter((entry) => entry.reviewed);
    const exampleCopy = copyOf(examples);
    const publicCopy = `${file}\n${copyOf(seoPages)}`;
    for (const pattern of claimPatterns) {
      assert.equal(pattern.test(publicCopy), false, `${pattern} matched public seo copy`);
    }
    assert.equal(brandPattern.test(exampleCopy), false);
    for (const entry of examples) {
      assert.equal(entry.reviewed, false);
      assert.equal(entry.priceEstimate.sources.length, 0);
    }
    assert.match(file, /"reviewed": false/);
    assert.match(file, /"reviewed": true/);
    assert.match(exampleCopy, /example guide/i);
    assert.equal(reviewed.length, 58);
    assert.equal(reviewed.some((entry) => entry.type === "worth-it"), true);
    assert.equal(reviewed.some((entry) => entry.type === "dupes"), true);
    for (const guide of BATCH_2_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_3_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_4_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_5_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_6_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_7_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_8_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
    }
    for (const guide of BATCH_9_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(entry.occasion, "Valentine's gifts", guide.slug);
    }
  });

  it("renders the Batch 2 holiday and winter guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    for (const guide of BATCH_2_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 3 gift and returns guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_3_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 4 returns and gift-card guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_4_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 5 gift-card and winter guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_5_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 6 gift-card, return, and travel guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_6_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 9 Valentine gift fragrance, bracelet, and beauty guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_9_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 8 January hydration, hair-tool, and health-ring guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_8_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("renders the Batch 7 January fitness, sale, and wardrobe guides and lists them in the sitemap", async () => {
    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.length, 69);
    for (const guide of BATCH_7_GUIDES) {
      const entry = getSeoPage(guide.type, guide.slug);
      assert.ok(entry, guide.slug);
      assert.equal(entry.reviewed, true, guide.slug);
      assert.equal(urls.includes(absoluteUrl(seoPagePath(entry))), true, guide.slug);
      assert.deepEqual(jsonLdIssues(seoPageStructuredData(entry)), [], guide.slug);
      const metadata =
        guide.type === "worth-it"
          ? await worthItMetadata({ params: Promise.resolve({ slug: guide.slug }) })
          : await dupesMetadata({ params: Promise.resolve({ slug: guide.slug }) });
      assert.deepEqual(metadata.robots, { index: true, follow: true }, guide.slug);
      const page =
        guide.type === "worth-it"
          ? await WorthItGuidePage({ params: Promise.resolve({ slug: guide.slug }) })
          : await DupesGuidePage({ params: Promise.resolve({ slug: guide.slug }) });
      assert.ok(page, guide.slug);
    }
  });

  it("requires a source for every price on a reviewed guide", () => {
    const footer = readFileSync(path.join(process.cwd(), "src/components/site-footer.tsx"), "utf8");
    assert.match(footer, /href: "\/worth-it"/);
    assert.match(footer, /href: "\/dupes"/);
    assert.match(footer, /href: "\/keep-or-return"/);

    for (const entry of seoPages.filter((page) => page.reviewed)) {
      assert.ok(entry.priceEstimate.sources.length >= 1, entry.slug);
      const estimatePrices = entry.priceEstimate.sources.map((source) => source.price);
      assert.equal(entry.priceEstimate.low, Math.min(...estimatePrices), entry.slug);
      assert.equal(entry.priceEstimate.high, Math.max(...estimatePrices), entry.slug);
      for (const source of entry.priceEstimate.sources) {
        assert.equal(source.url.startsWith("https://"), true, entry.slug);
        assert.equal(source.checkedOn, entry.priceEstimate.checkedOn, entry.slug);
      }
      for (const dupe of entry.dupes) {
        assert.ok(dupe.sources.length >= 1, `${entry.slug} ${dupe.name}`);
        assert.equal(
          dupe.sources.some((source) => source.price === dupe.estimatedPrice),
          true,
          `${entry.slug} ${dupe.name}`
        );
        for (const source of dupe.sources) {
          assert.equal(source.url.startsWith("https://"), true, dupe.name);
        }
      }

      const sourced = new Set<number>([
        ...entry.priceEstimate.sources.map((source) => source.price),
        ...entry.dupes.flatMap((dupe) => dupe.sources.map((source) => source.price)),
      ]);
      const text = [
        entry.reasoning,
        ...entry.faqs.flatMap((faq) => [faq.question, faq.answer]),
        ...entry.dupes.flatMap((dupe) => [dupe.why]),
      ].join("\n");
      for (const match of text.matchAll(/\$(\d+(?:\.\d{1,2})?)/g)) {
        assert.equal(sourced.has(Number(match[1])), true, `${entry.slug} mentions $${match[1]} without a source`);
      }

      const note = formatPriceSources(entry.priceEstimate.sources);
      assert.match(note, /^Prices checked [A-Z][a-z]+ \d{1,2}, \d{4} at /);
      assert.equal(/rating|stars?/i.test(note), false, note);
      for (const dupe of entry.dupes) {
        const dupeNote = formatPriceSources(dupe.sources);
        assert.match(dupeNote, /^Prices checked /);
        assert.equal(/rating|stars?/i.test(dupeNote), false, dupeNote);
      }
    }
  });
});

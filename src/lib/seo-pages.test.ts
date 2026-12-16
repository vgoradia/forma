import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import type { Metadata } from "next";
import DupesGuidePage, {
  generateMetadata as dupesMetadata,
  generateStaticParams as dupesParams,
} from "@/app/dupes/[slug]/page";
import DupesIndexPage from "@/app/dupes/page";
import sitemap, { buildSitemap } from "@/app/sitemap";
import WorthItGuidePage, {
  generateMetadata as worthItMetadata,
  generateStaticParams as worthItParams,
} from "@/app/worth-it/[slug]/page";
import WorthItIndexPage, { metadata as worthItIndex } from "@/app/worth-it/page";
import { absoluteUrl, SHARE_IMAGE } from "@/lib/seo";
import {
  getSeoPage,
  guidesForDeploy,
  indexableSeoSitemapEntries,
  isGuideServed,
  isSeoIndexServed,
  jsonLdIssues,
  parseSeoPages,
  formatCheckedOn,
  priceEstimateSentence,
  publishedGuides,
  publishedWorthItPages,
  seoBreadcrumbLabel,
  seoPageDescription,
  seoPageHeading,
  seoPageMetadata,
  seoPagePath,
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
  "/pricing",
  "/about",
  "/analysis/demo",
  "/privacy",
  "/terms",
  "/affiliate-disclosure",
];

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

function imageUrl(metadata: Metadata): string {
  const images = metadata.openGraph?.images;
  const first = Array.isArray(images) ? images[0] : images;
  if (typeof first === "string") return first;
  if (first && typeof first === "object" && "url" in first) return String(first.url);
  return "";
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
      validEntry({ slug: "alpha-item", reviewed: true }),
      validEntry({
        slug: "beta-coat",
        type: "dupes",
        reviewed: false,
        dupes: [{ name: "A simpler coat", estimatedPrice: 30, why: "Same color with less cloth." }],
      }),
      validEntry({ slug: "gamma-item", reviewed: true }),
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
      assert.deepEqual(guidesForDeploy().map((page) => page.slug), []);
      assert.deepEqual(worthItParams(), []);
      assert.deepEqual(dupesParams(), []);
      assert.equal(isSeoIndexServed("worth-it"), false);
      assert.equal(isSeoIndexServed("dupes"), false);
      for (const entry of seoPages) {
        assert.equal(entry.reviewed, false);
        assert.equal(isGuideServed(entry), false);
      }

      const dress = await worthItMetadata({ params: Promise.resolve({ slug: "black-satin-slip-dress" }) });
      const coat = await dupesMetadata({ params: Promise.resolve({ slug: "cream-wool-coat" }) });
      assert.deepEqual(dress.robots, { index: false, follow: false });
      assert.equal(dress.description, undefined);
      assert.deepEqual(coat.robots, { index: false, follow: false });
      assert.equal(coat.description, undefined);

      await assert.rejects(
        () => WorthItGuidePage({ params: Promise.resolve({ slug: "black-satin-slip-dress" }) }),
        (error: unknown) => notFoundDigest(error).includes("404")
      );
      await assert.rejects(
        () => DupesGuidePage({ params: Promise.resolve({ slug: "cream-wool-coat" }) }),
        (error: unknown) => notFoundDigest(error).includes("404")
      );
      assert.throws(() => WorthItIndexPage(), (error: unknown) => notFoundDigest(error).includes("404"));
      assert.throws(() => DupesIndexPage(), (error: unknown) => notFoundDigest(error).includes("404"));

      const urls = sitemap().map((entry) => entry.url);
      assert.equal(urls.some((url) => url.includes("/worth-it") || url.includes("/dupes")), false);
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
  it("gives each guide a canonical url, a unique description, and the shared card image", () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const entry of seoPages) {
      const metadata = seoPageMetadata(entry);
      titles.add(String(metadata.title));
      descriptions.add(String(metadata.description));
      assert.equal(metadata.title, seoPageTitle(entry));
      assert.equal(metadata.description, seoPageDescription(entry));
      assert.equal(metadata.alternates?.canonical, absoluteUrl(seoPagePath(entry)));
      assert.equal(metadata.openGraph?.url, absoluteUrl(seoPagePath(entry)));
      assert.equal(imageUrl(metadata), absoluteUrl(SHARE_IMAGE.path));
      assert.match(String(metadata.description), /estimate/i);
      assert.match(priceEstimateSentence(entry), /Estimated price range/);
      assert.equal(
        priceEstimateSentence(entry).includes(`checked ${formatCheckedOn(entry.priceEstimate.checkedOn)}`),
        true
      );
      assert.equal(seoScanPath(entry.slug), `/scan?utm_source=seo&utm_content=${entry.slug}`);
    }
    assert.equal(titles.size, seoPages.length);
    assert.equal(descriptions.size, seoPages.length);
    assert.equal(seoPageHeading(getSeoPage("worth-it", "black-satin-slip-dress")!), "Is the black satin slip dress worth it?");
    assert.equal(seoPageHeading(getSeoPage("dupes", "cream-wool-coat")!), "Cream wool coat dupes");
    assert.equal(seoScanPath("worth-it"), "/scan?utm_source=seo&utm_content=worth-it");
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

      const crumbs = parsed["@graph"].find((node) => node["@type"] === "BreadcrumbList")?.itemListElement as Array<{
        name: string;
        item: string;
      }>;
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

  it("keeps example copy generic and labels every price as an estimate", () => {
    const file = readFileSync(path.join(process.cwd(), "content/seo-pages.json"), "utf8");
    const generated = seoPages
      .flatMap((entry) => [
        seoPageTitle(entry),
        seoPageDescription(entry),
        priceEstimateSentence(entry),
        entry.reasoning,
        entry.itemName,
        ...entry.faqs.flatMap((faq) => [faq.question, faq.answer]),
        ...entry.dupes.flatMap((dupe) => [dupe.name, dupe.why, String(dupe.estimatedPrice)]),
      ])
      .join("\n");
    const blob = `${file}\n${generated}`;
    for (const pattern of FORBIDDEN_COPY) {
      assert.equal(pattern.test(blob), false, `${pattern} matched public seo copy`);
    }
    assert.match(file, /"reviewed": false/);
    assert.equal(file.includes('"reviewed": true'), false);
    assert.match(blob, /example guide/i);
  });
});

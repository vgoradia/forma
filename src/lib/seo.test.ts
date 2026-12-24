import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { Metadata } from "next";
import sitemap from "@/app/sitemap";
import { generateMetadata as analysisMetadata } from "@/app/(app)/analysis/[id]/layout";
import { metadata as aboutMetadata } from "@/app/about/page";
import { metadata as affiliateMetadata } from "@/app/affiliate-disclosure/page";
import { metadata as loginMetadata } from "@/app/login/page";
import { metadata as homeMetadata } from "@/app/page";
import { metadata as pricingMetadata } from "@/app/pricing/page";
import { metadata as privacyMetadata } from "@/app/privacy/page";
import { metadata as scanMetadata } from "@/app/(app)/scan/page";
import { generateMetadata as dupesMetadata } from "@/app/dupes/[slug]/page";
import { metadata as dupesIndexMetadata } from "@/app/dupes/page";
import { metadata as termsMetadata } from "@/app/terms/page";
import { generateMetadata as worthItMetadata } from "@/app/worth-it/[slug]/page";
import { metadata as worthItIndexMetadata } from "@/app/worth-it/page";
import { metadata as keepOrReturnMetadata } from "@/app/keep-or-return/page";
import { KEEP_OR_RETURN_OG } from "@/lib/keep-or-return";
import { getSeoPage, seoPageOgAlt, seoPageShareImage } from "@/lib/seo-pages";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";
import {
  HOME_DESCRIPTION,
  HOME_TITLE,
  SHARE_IMAGE,
  absoluteUrl,
  homepageStructuredData,
  pageMetadata,
} from "./seo";

type ImageFields = {
  url?: string | URL;
  width?: string | number;
  height?: string | number;
  alt?: string;
};

function firstImage(images: unknown): ImageFields {
  const value = Array.isArray(images) ? images[0] : images;
  if (typeof value === "string" || value instanceof URL) return { url: value };
  if (value && typeof value === "object" && "url" in value) return value as ImageFields;
  assert.fail("missing share image");
}

async function metadataForSitemapPath(
  path: string,
  known: Record<string, Metadata>
): Promise<Metadata | undefined> {
  if (known[path]) return known[path];
  if (path === "/worth-it") return worthItIndexMetadata;
  if (path === "/dupes") return dupesIndexMetadata;
  const worthIt = /^\/worth-it\/([^/]+)$/.exec(path);
  if (worthIt) return worthItMetadata({ params: Promise.resolve({ slug: worthIt[1] }) });
  const dupes = /^\/dupes\/([^/]+)$/.exec(path);
  if (dupes) return dupesMetadata({ params: Promise.resolve({ slug: dupes[1] }) });
  return undefined;
}

function assertShareMetadata(metadata: Metadata, path: string) {
  assert.equal(typeof metadata.title, "string");
  assert.equal(typeof metadata.description, "string");
  const title = metadata.title as string;
  const description = metadata.description as string;
  assert.ok(title.length > 0);
  assert.ok(description.length > 0);
  assert.equal(/\b8\b/.test(description), false, description);
  assert.equal(description.includes("300"), false, description);

  const canonical = metadata.alternates?.canonical;
  assert.equal(canonical, absoluteUrl(path));

  const og = metadata.openGraph;
  assert.ok(og);
  assert.equal(og.title, title);
  assert.equal(og.description, description);
  assert.equal(og.url, canonical);
  assert.equal(og.siteName, "Forma");
  assert.equal("type" in og ? og.type : undefined, "website");

  const ogImage = firstImage(og.images);
  const ogUrl = String(ogImage.url);
  assert.equal(ogUrl, absoluteUrl(SHARE_IMAGE.path));
  assert.equal(new URL(ogUrl).protocol, "https:");
  assert.equal(ogImage.width, SHARE_IMAGE.width);
  assert.equal(ogImage.height, SHARE_IMAGE.height);
  assert.equal(ogImage.alt, SHARE_IMAGE.alt);

  const twitter = metadata.twitter;
  assert.ok(twitter);
  assert.equal("card" in twitter ? twitter.card : undefined, "summary_large_image");
  assert.equal(twitter.title, title);
  assert.equal(twitter.description, description);
  const twitterImage = firstImage(twitter.images);
  assert.equal(String(twitterImage.url), ogUrl);
}

describe("page share metadata", () => {
  it("includes an absolute image on every page that uses the helper", () => {
    const metadata = pageMetadata({
      path: "/example",
      title: "Example — Forma",
      description: "An example public page.",
    });
    assertShareMetadata(metadata, "/example");
  });

  it("emits matching share tags for every sitemap page and login", async () => {
    const demo = await analysisMetadata({ params: Promise.resolve({ id: "demo" }) });
    const pages: Record<string, Metadata> = {
      "/": homeMetadata,
      "/scan": scanMetadata,
      "/pricing": pricingMetadata,
      "/about": aboutMetadata,
      "/analysis/demo": demo,
      "/privacy": privacyMetadata,
      "/terms": termsMetadata,
      "/affiliate-disclosure": affiliateMetadata,
      "/keep-or-return": keepOrReturnMetadata,
      "/login": loginMetadata,
    };

    const sitemapPaths = sitemap().map((entry) => new URL(entry.url).pathname);
    const resolved: Record<string, Metadata> = {};
    for (const path of sitemapPaths) {
      const metadata = await metadataForSitemapPath(path, pages);
      assert.ok(metadata, `sitemap path ${path} has no metadata assertion`);
      resolved[path] = metadata;
    }

    for (const path of [...sitemapPaths, "/login"]) {
      if (path === "/keep-or-return") {
        const metadata = resolved[path] ?? pages[path];
        assert.equal(metadata.alternates?.canonical, absoluteUrl(path));
        const og = metadata.openGraph;
        assert.ok(og);
        const ogImage = firstImage(og.images);
        assert.equal(String(ogImage.url), absoluteUrl(KEEP_OR_RETURN_OG.path));
        continue;
      }
      if (/^\/(worth-it|dupes)\/[^/]+$/.test(path)) {
        const metadata = resolved[path] ?? pages[path];
        assert.equal(typeof metadata.title, "string");
        assert.equal(typeof metadata.description, "string");
        assert.equal(metadata.alternates?.canonical, absoluteUrl(path));
        const og = metadata.openGraph;
        assert.ok(og);
        assert.equal(og.title, metadata.title);
        assert.equal(og.description, metadata.description);
        assert.equal(og.url, metadata.alternates?.canonical);
        const twitter = metadata.twitter;
        assert.ok(twitter);
        assert.equal("card" in twitter ? twitter.card : undefined, "summary_large_image");
        const slug = path.split("/")[2] ?? "";
        const type = path.startsWith("/worth-it/") ? "worth-it" : "dupes";
        const entry = getSeoPage(type, slug);
        assert.ok(entry, path);
        const expected = seoPageShareImage(entry);
        const guideOgImage = firstImage(og.images);
        const guideTwitterImage = firstImage(twitter.images);
        assert.equal(String(guideOgImage.url), expected.url);
        assert.equal(String(guideTwitterImage.url), expected.url);
        assert.equal(guideOgImage.alt, seoPageOgAlt(entry));
        assert.equal(guideTwitterImage.alt, seoPageOgAlt(entry));
        assert.equal(guideOgImage.alt === "Forma worth-it guide" || guideOgImage.alt === "Forma dupes guide", false);
        continue;
      }
      assertShareMetadata(resolved[path] ?? pages[path], path);
    }

    assert.equal(pages["/"].title, HOME_TITLE);
    assert.equal(pages["/"].description, HOME_DESCRIPTION);
    assert.equal(pages["/scan"].title, "Scan a find — Forma");
    assert.equal(pages["/scan"].twitter && pages["/scan"].twitter.title, "Scan a find — Forma");
    assert.equal(pages["/pricing"].title, "Pricing — Forma");
    assert.equal(pages["/analysis/demo"].title, "Sample verdict — Forma");
    assert.match(String(pages["/pricing"].description), /\$9\.99\/mo|Forma Plus/);
    assert.equal(String(pages["/pricing"].description).includes(getFormaPlusPriceLabel()), true);
  });

  it("keeps private analysis pages out of the index", async () => {
    const hidden = await analysisMetadata({ params: Promise.resolve({ id: "not-a-demo" }) });
    assert.deepEqual(hidden.robots, { index: false, follow: true });
    assert.equal(hidden.openGraph, undefined);
  });
});

describe("homepage structured data", () => {
  it("parses Organization, WebSite, and a monthly Plus offer plus a free offer", () => {
    const data = homepageStructuredData("$9.99/mo");
    const parsed = JSON.parse(JSON.stringify(data)) as typeof data;
    assert.equal(parsed["@context"], "https://schema.org");

    const graph = parsed["@graph"];
    const organization = graph.find((node) => node["@type"] === "Organization");
    const website = graph.find((node) => node["@type"] === "WebSite");
    const app = graph.find(
      (node) =>
        Array.isArray(node["@type"]) &&
        node["@type"].includes("SoftwareApplication") &&
        node["@type"].includes("WebApplication")
    );

    assert.ok(organization);
    assert.equal(organization.name, "Forma");
    assert.equal(organization.email, "contact@shopwithforma.com");
    assert.equal(organization.founder.name, "Veer Goradia");
    assert.equal(organization.logo, absoluteUrl("/forma-logo.png"));

    assert.ok(website);
    assert.equal(website.name, "Forma");
    assert.equal(website.url, absoluteUrl("/"));
    assert.ok(website.publisher);
    assert.equal(website.publisher["@id"], organization["@id"]);

    assert.ok(app);
    assert.equal(app.applicationCategory, "ShoppingApplication");
    assert.equal(app.operatingSystem, "Web");
    const free = app.offers.find((offer) => offer.price === "0");
    const plus = app.offers.find((offer) => offer.name === "Forma Plus");
    assert.ok(free);
    assert.equal(free.priceCurrency, "USD");
    assert.ok(plus);
    assert.equal(plus.price, "9.99");
    assert.equal(plus.priceCurrency, "USD");
    assert.equal(plus.priceSpecification?.price, "9.99");
    assert.equal(plus.priceSpecification?.priceCurrency, "USD");
    assert.equal(plus.priceSpecification?.unitText, "MONTH");
    assert.match(plus.description ?? "", /monthly/i);

    const serialized = JSON.stringify(parsed);
    assert.equal(/\b8\b/.test(serialized), false);
    assert.equal(serialized.includes("300"), false);
    assert.equal(/aggregateRating|reviewCount|ratingValue/i.test(serialized), false);
  });

  it("does not invent a Plus price when the label has no amount", () => {
    const offers = homepageStructuredData("included")["@graph"].find((node) => Array.isArray(node["@type"]))?.offers;
    assert.deepEqual(
      offers?.map((offer) => offer.price),
      ["0"]
    );
  });
});

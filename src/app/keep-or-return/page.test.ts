import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import sitemap from "@/app/sitemap";
import { metadata as keepOrReturnPageMetadata } from "./page";
import { EMAIL_SIGNUP_SOURCES } from "@/lib/email-signup";
import {
  KEEP_OR_RETURN_DESCRIPTION,
  KEEP_OR_RETURN_EMAIL_HEADING,
  KEEP_OR_RETURN_EMAIL_HELPER,
  KEEP_OR_RETURN_FAQS,
  KEEP_OR_RETURN_GIFT_GUIDES,
  KEEP_OR_RETURN_GIFTS_HEADING,
  KEEP_OR_RETURN_SCAN_HREF,
  KEEP_OR_RETURN_TITLE,
  keepOrReturnGiftHrefs,
  keepOrReturnPopularGifts,
  keepOrReturnStructuredData,
} from "@/lib/keep-or-return";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { absoluteUrl } from "@/lib/seo";
import { publishedGuides, seoPagePath, seoPages } from "@/lib/seo-pages";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("keep or return landing", () => {
  it("publishes canonical, Open Graph, and structured data for the seasonal page", () => {
    assert.equal(keepOrReturnPageMetadata.title, KEEP_OR_RETURN_TITLE);
    assert.equal(keepOrReturnPageMetadata.description, KEEP_OR_RETURN_DESCRIPTION);
    assert.equal(keepOrReturnPageMetadata.alternates?.canonical, absoluteUrl("/keep-or-return"));
    assert.equal(/\b8\b/.test(String(keepOrReturnPageMetadata.description)), false);
    assert.equal(String(keepOrReturnPageMetadata.description).includes("300"), false);

    const og = keepOrReturnPageMetadata.openGraph;
    assert.ok(og);
    assert.equal(og.title, KEEP_OR_RETURN_TITLE);
    const image = Array.isArray(og.images) ? og.images[0] : og.images;
    assert.ok(image && typeof image === "object" && "url" in image);
    assert.equal(String(image.url), absoluteUrl("/keep-or-return/opengraph-image"));

    const jsonLd = keepOrReturnStructuredData();
    const serialized = JSON.stringify(jsonLd);
    assert.equal(jsonLd["@context"], "https://schema.org");
    assert.match(serialized, /Keep verdict/);
    assert.match(serialized, /Return verdict/);
    assert.match(serialized, /Exchange verdict/);
    assert.match(serialized, /receipt or tag/);
    assert.match(serialized, /estimated prices, not live retailer prices/);
    assert.match(serialized, new RegExp(`${GUEST_SCANS_PER_MONTH} free scans without an account`));
    assert.equal(KEEP_OR_RETURN_FAQS.length >= 5, true);
    assert.equal(KEEP_OR_RETURN_FAQS.length <= 6, true);
    const faq = jsonLd["@graph"].find((node) => node["@type"] === "FAQPage");
    assert.ok(faq);
    assert.equal(Array.isArray(faq.mainEntity), true);
    assert.equal(Array.isArray(faq.mainEntity) ? faq.mainEntity.length : 0, KEEP_OR_RETURN_FAQS.length);
    assert.equal(/\b8\b/.test(serialized), false);
    assert.equal(serialized.includes("300"), false);
    assert.equal(/live price/i.test(String(keepOrReturnPageMetadata.description)), false);
    assert.match(String(keepOrReturnPageMetadata.description), /estimated prices/i);
  });

  it("links the landing CTA to return-mode scan and appears on the homepage and sitemap", () => {
    const page = source("src/app/keep-or-return/page.tsx");
    const copy = source("src/lib/keep-or-return.ts");
    const home = source("src/app/page.tsx");
    const og = source("src/app/keep-or-return/opengraph-image.tsx");
    assert.match(page, /KEEP_OR_RETURN_SCAN_HREF/);
    assert.equal(KEEP_OR_RETURN_SCAN_HREF, "/scan?mode=return");
    assert.match(page, /Keep/);
    assert.match(page, /Return/);
    assert.match(page, /Exchange/);
    assert.match(page, /Price estimates/);
    assert.equal(/live price/i.test(page), false);
    assert.match(page, /dupes/i);
    assert.match(page, /review signal/i);
    assert.equal(page.includes("KEEP_OR_RETURN_FAQS"), true);
    for (const faq of KEEP_OR_RETURN_FAQS) {
      assert.equal(copy.includes(faq.question), true, faq.question);
      if (faq.answer.includes(String(GUEST_SCANS_PER_MONTH))) {
        assert.match(copy, /GUEST_SCANS_PER_MONTH/);
        assert.match(faq.answer, new RegExp(`${GUEST_SCANS_PER_MONTH} free scans without an account`));
      } else {
        assert.equal(copy.includes(faq.answer), true, faq.answer);
      }
    }
    assert.match(home, /href="\/keep-or-return"/);
    assert.match(og, /renderKeepOrReturnOgImage/);
    assert.equal(page.includes("300"), false);
    assert.equal(/8\s+free\s+scans/i.test(page), false);
    assert.equal(/8\s+scans/i.test(page), false);
    assert.match(page, /EmailSignupForm/);
    assert.match(page, /EMAIL_SIGNUP_SOURCES\.keepOrReturn/);
    assert.equal(EMAIL_SIGNUP_SOURCES.keepOrReturn, "keep_or_return");
    assert.match(page, /KEEP_OR_RETURN_EMAIL_HEADING/);
    assert.match(page, /KEEP_OR_RETURN_EMAIL_HELPER/);
    assert.match(KEEP_OR_RETURN_EMAIL_HEADING, /worth-it, dupe, and return-season/i);
    assert.match(KEEP_OR_RETURN_EMAIL_HELPER, /no spam/i);
    assert.equal(/price drop|price alert/i.test(`${KEEP_OR_RETURN_EMAIL_HEADING} ${KEEP_OR_RETURN_EMAIL_HELPER}`), false);
    assert.match(page, /keepOrReturnPopularGifts/);
    assert.match(page, /KEEP_OR_RETURN_GIFTS_HEADING/);
    assert.equal(KEEP_OR_RETURN_GIFTS_HEADING, "Popular gifts people double-check");
    assert.match(page, /min-h-11/);

    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.includes("https://www.shopwithforma.com/keep-or-return"), true);
  });

  it("links only reviewed worth-it and dupes guides from the seasonal landing page", () => {
    const gifts = keepOrReturnPopularGifts();
    assert.equal(gifts.length > 0, true);
    assert.equal(gifts.length <= 6, true);

    const hrefs = keepOrReturnGiftHrefs(gifts);
    const reviewedPaths = new Set(
      [...publishedGuides("worth-it"), ...publishedGuides("dupes")].map((entry) => seoPagePath(entry))
    );
    for (const href of hrefs) {
      assert.equal(reviewedPaths.has(href), true, href);
    }

    for (const slug of ["black-satin-slip-dress", "white-leather-sneaker", "cream-wool-coat"]) {
      assert.equal(
        hrefs.some((href) => href.endsWith(`/${slug}`)),
        false,
        slug
      );
    }

    for (const pair of KEEP_OR_RETURN_GIFT_GUIDES) {
      const worthIt = seoPages.find((page) => page.slug === pair.worthItSlug);
      const dupes = seoPages.find((page) => page.slug === pair.dupesSlug);
      if (worthIt?.reviewed) {
        assert.equal(hrefs.includes(`/worth-it/${pair.worthItSlug}`), true, pair.worthItSlug);
      }
      if (dupes?.reviewed) {
        assert.equal(hrefs.includes(`/dupes/${pair.dupesSlug}`), true, pair.dupesSlug);
      }
    }

    const unreviewedOnly = seoPages.map((page) => ({ ...page, reviewed: false }));
    assert.deepEqual(keepOrReturnPopularGifts(unreviewedOnly), []);

    const fallbackPages = seoPages.map((page) => ({
      ...page,
      reviewed: page.slug === "nike-dunk-low" || page.slug === "nike-dunk-low-dupes",
    }));
    const fallback = keepOrReturnPopularGifts(fallbackPages);
    assert.equal(fallback.length, 1);
    assert.equal(fallback[0]?.worthIt?.slug, "nike-dunk-low");
    assert.equal(fallback[0]?.dupes?.slug, "nike-dunk-low-dupes");
  });
});

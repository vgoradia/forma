import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DupesGuidePage from "@/app/dupes/[slug]/page";
import WorthItGuidePage from "@/app/worth-it/[slug]/page";
import { SeoLandingPage } from "@/components/seo-landing-page";
import { relatedReviewedGuides, reviewedPairedSeoGuide } from "@/lib/seo-guide-links";
import {
  getSeoPage,
  seoPageBreadcrumbs,
  seoPageHeading,
  seoPagePath,
  seoPageStructuredData,
  seoPages,
} from "@/lib/seo-pages";
import { absoluteUrl } from "@/lib/seo";

const UNREVIEWED_SLUGS = ["black-satin-slip-dress", "cream-wool-coat", "white-leather-sneaker"] as const;

async function renderGuide(type: "worth-it" | "dupes", slug: string): Promise<string> {
  const page =
    type === "worth-it"
      ? await WorthItGuidePage({ params: Promise.resolve({ slug }) })
      : await DupesGuidePage({ params: Promise.resolve({ slug }) });
  return renderToStaticMarkup(page);
}

describe("guide page internal links", () => {
  it("server-renders the paired dupes link, related guides, and matching breadcrumbs", async () => {
    const worthItHtml = await renderGuide("worth-it", "hoka-clifton-11");
    const dupesHtml = await renderGuide("dupes", "hoka-clifton-11-dupes");
    const worthIt = getSeoPage("worth-it", "hoka-clifton-11");
    const dupes = getSeoPage("dupes", "hoka-clifton-11-dupes");
    assert.ok(worthIt);
    assert.ok(dupes);

    assert.match(worthItHtml, /href="\/dupes\/hoka-clifton-11-dupes"/);
    assert.match(worthItHtml, /Related guides/);
    assert.match(worthItHtml, /href="\/worth-it"/);
    assert.match(worthItHtml, /BreadcrumbList/);
    assert.match(dupesHtml, /href="\/worth-it\/hoka-clifton-11"/);
    assert.match(dupesHtml, /Related guides/);
    assert.match(dupesHtml, /href="\/dupes"/);

    const worthItPair = reviewedPairedSeoGuide(worthIt);
    const dupesPair = reviewedPairedSeoGuide(dupes);
    assert.ok(worthItPair);
    assert.ok(dupesPair);
    assert.equal(worthItHtml.includes(`href="${seoPagePath(worthItPair)}"`), true);
    assert.equal(dupesHtml.includes(`href="${seoPagePath(dupesPair)}"`), true);

    for (const related of relatedReviewedGuides(worthIt)) {
      assert.equal(worthItHtml.includes(`href="${seoPagePath(related)}"`), true, related.slug);
    }
    for (const related of relatedReviewedGuides(dupes)) {
      assert.equal(dupesHtml.includes(`href="${seoPagePath(related)}"`), true, related.slug);
    }

    assert.equal(dupesHtml.includes('href="/worth-it/hoka-clifton-11"'), true);
    for (const html of [worthItHtml, dupesHtml]) {
      for (const slug of UNREVIEWED_SLUGS) {
        assert.equal(html.includes(slug), false, slug);
      }
    }

    const worthItCrumbs = seoPageBreadcrumbs(worthIt);
    const dupesCrumbs = seoPageBreadcrumbs(dupes);
    assert.deepEqual(
      worthItCrumbs.map((crumb) => crumb.label),
      ["Forma", "Worth it", "HOKA Clifton 11"]
    );
    assert.deepEqual(
      dupesCrumbs.map((crumb) => crumb.label),
      ["Forma", "Dupes", "HOKA Clifton 11 dupes"]
    );

    const worthItLd = seoPageStructuredData(worthIt);
    const dupesLd = seoPageStructuredData(dupes);
    const worthItLdCrumbs = worthItLd["@graph"].find((node) => node["@type"] === "BreadcrumbList")
      ?.itemListElement as Array<{ name: string; item: string }>;
    const dupesLdCrumbs = dupesLd["@graph"].find((node) => node["@type"] === "BreadcrumbList")
      ?.itemListElement as Array<{ name: string; item: string }>;
    assert.deepEqual(
      worthItLdCrumbs.map((crumb) => crumb.name),
      worthItCrumbs.map((crumb) => crumb.label)
    );
    assert.deepEqual(
      dupesLdCrumbs.map((crumb) => crumb.name),
      dupesCrumbs.map((crumb) => crumb.label)
    );
    assert.equal(dupesLdCrumbs[1]?.item, absoluteUrl("/dupes"));
    assert.equal(worthItHtml.includes(seoPageHeading(worthItPair)), true);
  });

  it("does not link unreviewed placeholders from a reviewed guide render", () => {
    const published = seoPages.find((page) => page.reviewed && page.type === "worth-it");
    assert.ok(published);
    const html = renderToStaticMarkup(createElement(SeoLandingPage, { entry: published }));
    for (const slug of UNREVIEWED_SLUGS) {
      assert.equal(html.includes(`/worth-it/${slug}`), false, slug);
      assert.equal(html.includes(`/dupes/${slug}`), false, slug);
    }
    assert.match(html, /Related guides/);
  });
});

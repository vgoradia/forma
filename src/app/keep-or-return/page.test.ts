import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import sitemap from "@/app/sitemap";
import { metadata as keepOrReturnPageMetadata } from "./page";
import {
  KEEP_OR_RETURN_DESCRIPTION,
  KEEP_OR_RETURN_FAQS,
  KEEP_OR_RETURN_SCAN_HREF,
  KEEP_OR_RETURN_TITLE,
  keepOrReturnStructuredData,
} from "@/lib/keep-or-return";
import { absoluteUrl } from "@/lib/seo";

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
      assert.equal(copy.includes(faq.answer), true, faq.answer);
    }
    assert.match(home, /href="\/keep-or-return"/);
    assert.match(og, /renderKeepOrReturnOgImage/);
    assert.equal(page.includes("300"), false);
    assert.equal(/8\s+free\s+scans/i.test(page), false);
    assert.equal(/8\s+scans/i.test(page), false);

    const urls = sitemap().map((entry) => entry.url);
    assert.equal(urls.includes("https://www.shopwithforma.com/keep-or-return"), true);
  });
});

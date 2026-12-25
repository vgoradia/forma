import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { GET as getLlmsFullTxt } from "@/app/llms-full.txt/route";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import { LLMS_TXT_CONTENT_TYPE } from "@/lib/llms-txt";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { absoluteUrl } from "@/lib/seo";
import {
  publishedDupesPages,
  publishedGuides,
  publishedWorthItPages,
  seoPageHeading,
  seoPagePath,
  seoPages,
} from "@/lib/seo-pages";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";

const CORE_PATHS = [
  "/",
  "/scan",
  "/keep-or-return",
  "/pricing",
  "/worth-it",
  "/dupes",
  "/about",
  "/analysis/demo",
  "/privacy",
  "/terms",
  "/affiliate-disclosure",
] as const;

const UNREVIEWED_SLUGS = ["black-satin-slip-dress", "cream-wool-coat", "white-leather-sneaker"] as const;

async function readPlainText(response: Response): Promise<string> {
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), LLMS_TXT_CONTENT_TYPE);
  assert.match(response.headers.get("cache-control") ?? "", /public/);
  return response.text();
}

function assertNoSignedInQuotaLeak(body: string, label: string) {
  assert.equal(/8\s+free\s+scans/i.test(body), false, `${label} mentions 8 free scans`);
  assert.equal(/8\s+scans/i.test(body), false, `${label} mentions 8 scans`);
  assert.equal(body.includes("FREE_SCANS_PER_MONTH"), false, `${label} leaks FREE_SCANS_PER_MONTH`);
  const pricing = body.split("## Pricing")[1]?.split(/\n## /)[0] ?? "";
  assert.ok(pricing.trim().length > 0, `${label} is missing a Pricing section`);
  assert.equal(/\b8\b/.test(pricing), false, `${label} pricing section leaks the signed-in free cap`);
}

function assertPublishedGuides(body: string, label: string) {
  const published = [...publishedWorthItPages(), ...publishedDupesPages()];
  assert.deepEqual(
    publishedWorthItPages().map((page) => page.slug),
    seoPages.filter((page) => page.reviewed && page.type === "worth-it").map((page) => page.slug)
  );
  assert.deepEqual(
    publishedDupesPages().map((page) => page.slug),
    seoPages.filter((page) => page.reviewed && page.type === "dupes").map((page) => page.slug)
  );
  assert.equal(published.length, publishedGuides("worth-it").length + publishedGuides("dupes").length);

  for (const page of published) {
    assert.equal(body.includes(absoluteUrl(seoPagePath(page))), true, `${label} missing ${page.slug}`);
    assert.equal(body.includes(seoPageHeading(page)), true, `${label} missing heading for ${page.slug}`);
  }

  for (const slug of UNREVIEWED_SLUGS) {
    const entry = seoPages.find((page) => page.slug === slug);
    assert.ok(entry, slug);
    assert.equal(entry.reviewed, false, slug);
    assert.equal(body.includes(slug), false, `${label} includes unreviewed ${slug}`);
    assert.equal(body.includes(absoluteUrl(seoPagePath(entry))), false, `${label} includes unreviewed URL ${slug}`);
  }

  for (const page of seoPages.filter((entry) => !entry.reviewed)) {
    assert.equal(body.includes(absoluteUrl(seoPagePath(page))), false, `${label} includes unreviewed ${page.slug}`);
  }
}

describe("llms.txt routes", () => {
  it("serves /llms.txt as plain text with core pages and published guides", async () => {
    const body = await readPlainText(getLlmsTxt());
    assert.match(body, /^# Forma\n/);
    assert.match(body, /^> /m);
    for (const path of CORE_PATHS) {
      assert.equal(body.includes(`](${absoluteUrl(path)})`), true, path);
    }
    assert.equal(body.includes(`${GUEST_SCANS_PER_MONTH} scans per month`), true);
    assert.equal(body.includes(`${GUEST_SCANS_PER_MONTH} free scans`), true);
    assert.equal(body.includes(getFormaPlusPriceLabel()), true);
    assertPublishedGuides(body, "/llms.txt");
    assertNoSignedInQuotaLeak(body, "/llms.txt");
  });

  it("serves /llms-full.txt as plain text with published guide fields from JSON", async () => {
    const body = await readPlainText(getLlmsFullTxt());
    assert.match(body, /^# Forma\n/);
    for (const path of CORE_PATHS) {
      assert.equal(body.includes(`](${absoluteUrl(path)})`), true, path);
    }
    assertPublishedGuides(body, "/llms-full.txt");
    assertNoSignedInQuotaLeak(body, "/llms-full.txt");

    for (const page of [...publishedWorthItPages(), ...publishedDupesPages()]) {
      assert.equal(body.includes(`URL: ${absoluteUrl(seoPagePath(page))}`), true, page.slug);
      assert.equal(body.includes(`Category: ${page.category}`), true, page.slug);
      assert.equal(body.includes(`Verdict: ${page.verdict}`), true, page.slug);
      assert.equal(body.includes(`Reasoning: ${page.reasoning}`), true, page.slug);
      assert.equal(body.includes(`Checked on: ${page.priceEstimate.checkedOn}`), true, page.slug);
      assert.equal(body.includes("Est. $"), true, page.slug);
      for (const source of page.priceEstimate.sources) {
        assert.equal(body.includes(source.retailer), true, `${page.slug} ${source.retailer}`);
        assert.equal(body.includes(source.url), true, `${page.slug} ${source.url}`);
      }
      if (page.type === "dupes") {
        assert.ok(page.dupes.length > 0, page.slug);
        for (const dupe of page.dupes) {
          assert.equal(body.includes(dupe.name), true, `${page.slug} ${dupe.name}`);
        }
      }
    }
  });
});

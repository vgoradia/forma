import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, it } from "vitest";
import {
  GUIDE_OG,
  GUIDE_OG_COPY,
  guideOgAlt,
  guideOgDupeLabel,
  guideOgPriceRange,
  renderGuideOgImage,
} from "./guide-og-card";
import { getSeoPage, seoPageMetadata, seoPages } from "./seo-pages";
import { SHARE_IMAGE, absoluteUrl } from "./seo";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("guide open graph cards", () => {
  it("keeps share copy on the item, verdict or dupes, and domain", () => {
    const text = Object.values(GUIDE_OG_COPY).join("\n");
    assert.match(text, /shopwithforma\.com/);
    assert.match(text, /Worth it/);
    assert.match(text, /Dupes/);
    assert.equal(/price drop/i.test(text), false);
    assert.equal(text.includes("300"), false);

    const worthIt = getSeoPage("worth-it", "stanley-quencher-h2-0-flowstate-tumbler");
    const dupes = getSeoPage("dupes", "stanley-quencher-dupes");
    assert.ok(worthIt);
    assert.ok(dupes);
    assert.equal(guideOgAlt(worthIt), `${worthIt.itemName} worth-it guide — ${worthIt.verdict} — Forma`);
    assert.equal(guideOgAlt(dupes), `${dupes.itemName} dupes guide — ${dupes.verdict} — Forma`);
    assert.equal(guideOgDupeLabel(1), "1 dupe");
    assert.equal(guideOgDupeLabel(dupes.dupes.length).endsWith("dupes"), dupes.dupes.length !== 1);
    assert.match(guideOgPriceRange(worthIt), /^Est\. \$/);
    assert.match(guideOgPriceRange(dupes), /^Est\. \$/);
    assert.equal(guideOgPriceRange(worthIt).startsWith("Est. "), true);
    if (worthIt.priceEstimate.low === worthIt.priceEstimate.high) {
      assert.equal(guideOgPriceRange(worthIt), `Est. $${worthIt.priceEstimate.low.toFixed(2)}`);
    } else {
      assert.equal(
        guideOgPriceRange(worthIt),
        `Est. $${worthIt.priceEstimate.low.toFixed(2)}–$${worthIt.priceEstimate.high.toFixed(2)}`
      );
    }

    const worthItRoute = source("src/app/worth-it/[slug]/opengraph-image.tsx");
    const dupesRoute = source("src/app/dupes/[slug]/opengraph-image.tsx");
    assert.match(worthItRoute, /renderGuideOgImage/);
    assert.match(dupesRoute, /renderGuideOgImage/);
    assert.match(worthItRoute, /getSeoPage\("worth-it"/);
    assert.match(dupesRoute, /getSeoPage\("dupes"/);
    assert.match(worthItRoute, /generateStaticParams/);
    assert.match(dupesRoute, /generateStaticParams/);
    assert.match(worthItRoute, /staticParamsFor\("worth-it"\)/);
    assert.match(dupesRoute, /staticParamsFor\("dupes"\)/);

    const worthItPage = source("src/app/worth-it/[slug]/page.tsx");
    const dupesPage = source("src/app/dupes/[slug]/page.tsx");
    assert.equal(worthItPage.includes("openGraph"), false);
    assert.equal(dupesPage.includes("openGraph"), false);
    assert.equal(worthItPage.includes("SHARE_IMAGE"), false);
    assert.equal(dupesPage.includes("SHARE_IMAGE"), false);

    for (const entry of seoPages) {
      const metadata = seoPageMetadata(entry);
      const serialized = JSON.stringify(metadata);
      assert.equal(serialized.includes(absoluteUrl(SHARE_IMAGE.path)), false, entry.slug);
      assert.equal(serialized.includes(`${entry.slug}/opengraph-image`), true, entry.slug);
      assert.equal(serialized.includes(guideOgAlt(entry)), true, entry.slug);
      assert.equal(serialized.includes("Forma worth-it guide"), false, entry.slug);
      assert.equal(serialized.includes("Forma dupes guide"), false, entry.slug);
    }
  });

  it("renders a 1200x630 png for a worth-it guide and a dupes guide", async () => {
    const worthIt = getSeoPage("worth-it", "stanley-quencher-h2-0-flowstate-tumbler");
    const dupes = getSeoPage("dupes", "ugg-classic-ultra-mini-dupes");
    assert.ok(worthIt);
    assert.ok(dupes);

    for (const entry of [worthIt, dupes]) {
      const response = renderGuideOgImage(entry);
      assert.equal(response.headers.get("content-type"), "image/png");
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(bytes.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

      const meta = await sharp(bytes).metadata();
      assert.equal(meta.format, "png");
      assert.equal(meta.width, GUIDE_OG.width);
      assert.equal(meta.height, GUIDE_OG.height);
    }
  });
});

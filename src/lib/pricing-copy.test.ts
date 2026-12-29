import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { FORMA_PLUS_PERKS } from "./plus-perks";
import {
  FREE_PLAN_POINTS,
  PLUS_PLAN_CARD,
  PLUS_PLAN_POINTS,
  PLUS_RENEWAL,
  PRICING_NOTES,
  PRIMARY_SCAN_CTA,
  SECONDARY_UPGRADE_CTA,
  formaPlusOfferAmount,
  freePlanLead,
  pricingIntro,
  pricingMetaDescription,
} from "./pricing-copy";
import { GUEST_SCANS_PER_MONTH } from "./scan-quota";
import { getFormaPlusPriceLabel } from "./stripe/public-config";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

const PUBLIC_PRICING_FILES = [
  "src/lib/pricing-copy.ts",
  "src/lib/product-hunt.ts",
  "src/components/pricing-plans.tsx",
  "src/components/product-hunt-banner.tsx",
  "src/components/marketing-header.tsx",
  "src/components/site-footer.tsx",
  "src/app/pricing/page.tsx",
  "src/app/page.tsx",
  "src/lib/pricing-examples.ts",
  "src/components/pricing-example-verdicts.tsx",
  "src/components/pricing-plan-comparison.tsx",
];

describe("public pricing copy", () => {
  it("describes guest scans and more free scans after Google or email sign-in, without the signed-in cap", () => {
    const lead = freePlanLead();
    assert.equal(
      lead,
      `${GUEST_SCANS_PER_MONTH} free scans a month as a guest. Sign in with Google or email for more free scans.`
    );
    assert.equal(
      pricingIntro(),
      `Start free with ${GUEST_SCANS_PER_MONTH} guest scans a month. Sign in with Google or email to get more free scans. Go Plus when you want unlimited scans.`
    );
    assert.equal(GUEST_SCANS_PER_MONTH, 3);
    assert.match(lead, /3 free scans/);
    assert.match(lead, /Sign in with Google or email/);
    assert.match(lead, /more free scans/);
    assert.equal(/\b8\b/.test(lead), false);
    assert.equal(lead.includes("300"), false);
    assert.equal(/\b8\b/.test(pricingIntro()), false);
    assert.equal(pricingIntro().includes("300"), false);
  });

  it("describes Plus as unlimited with generous fair use and only the perks the product delivers", () => {
    assert.equal(PLUS_PLAN_CARD, `For when ${GUEST_SCANS_PER_MONTH} free scans a month isn't enough.`);
    assert.deepEqual([...PLUS_PLAN_POINTS], [...FORMA_PLUS_PERKS]);
    assert.equal(PLUS_PLAN_POINTS.length, 2);
    assert.equal(PLUS_RENEWAL, "Renews monthly. Cancel anytime in Profile.");
    const card = [PLUS_PLAN_CARD, ...PLUS_PLAN_POINTS].join("\n");
    assert.equal(card.match(/Unlimited scans/g)?.length, 1);
    const plus = [PLUS_PLAN_CARD, ...PLUS_PLAN_POINTS, PLUS_RENEWAL, pricingIntro()].join("\n");
    assert.match(plus, /generous fair use/);
    assert.match(plus, /Cancel anytime/);
    assert.equal(/\b8\b/.test(plus), false);
    assert.equal(plus.includes("300"), false);
    assert.equal(/price watch/i.test(plus), false);
    assert.equal(/wardrobe/i.test(plus), false);
    assert.equal(/saved verdict/i.test(plus), false);
    assert.equal(/\bdupe/i.test(plus), false);
    assert.equal(/alert/i.test(plus), false);
  });

  it("keeps free-plan points to scans the free tier actually runs", () => {
    const free = FREE_PLAN_POINTS.join("\n");
    assert.match(free, /No sign-up/);
    assert.match(free, /buy \/ wait \/ skip/i);
    assert.equal(/\b8\b/.test(free), false);
    assert.equal(free.includes("300"), false);
  });

  it("puts the existing Plus price label in metadata without a second price", () => {
    const label = getFormaPlusPriceLabel();
    const description = pricingMetaDescription(label);
    assert.match(description, /3 free scans/);
    assert.match(description, /more free scans/);
    assert.match(description, /generous fair-use/);
    assert.match(description, /Cancel anytime/);
    assert.equal(description.includes(label), true);
    assert.equal(/\b8\b/.test(description), false);
    assert.equal(description.includes("300"), false);

    const custom = pricingMetaDescription("$4/mo");
    assert.equal(custom.includes("$4/mo"), true);
    assert.equal(custom.includes("$9.99"), false);
  });

  it("parses a display label for structured data and does not invent an amount", () => {
    assert.equal(formaPlusOfferAmount("$9.99/mo"), "9.99");
    assert.equal(formaPlusOfferAmount("included"), null);
    assert.equal(formaPlusOfferAmount(""), null);
  });

  it("points the primary action at a free scan and the secondary action at upgrade", () => {
    assert.equal(PRIMARY_SCAN_CTA, "Start a free scan");
    assert.equal(SECONDARY_UPGRADE_CTA, "Upgrade to Forma Plus");
    const plans = source("src/components/pricing-plans.tsx");
    assert.match(plans, /useFormaPlusCheckout/);
    assert.match(plans, /getFormaPlusPriceLabel/);
    assert.match(plans, /href="\/scan"/);
    assert.equal(plans.includes("/api/stripe/checkout"), false);
    assert.equal(plans.includes("router.push"), false);
  });

  it("does not publish the signed-in cap or the Plus ceiling", () => {
    for (const file of PUBLIC_PRICING_FILES) {
      const text = source(file);
      assert.equal(text.includes("300"), false, file);
      assert.equal(/8\s+free\s+scans/i.test(text), false, file);
      assert.equal(/8\s+scans/i.test(text), false, file);
      assert.equal(text.includes("FREE_SCANS_PER_MONTH"), false, file);
      assert.equal(text.includes("PLUS_FAIR_USE_PER_MONTH"), false, file);
    }

    const copy = source("src/lib/pricing-copy.ts");
    assert.equal(/\b8\b/.test(copy), false);
    const notes = PRICING_NOTES.join("\n");
    assert.equal(/\b8\b/.test(notes), false);
    assert.equal(notes.includes("300"), false);
  });

  it("links pricing from the header, footer, landing section, and metadata", () => {
    assert.match(source("src/components/marketing-header.tsx"), /href: "\/pricing"/);
    assert.match(
      source("src/components/marketing-header.tsx"),
      /inline-flex min-h-11 items-center justify-center[\s\S]*Scan free/
    );
    assert.match(source("src/components/site-footer.tsx"), /href: "\/pricing"/);
    assert.match(source("src/app/page.tsx"), /id="pricing"/);
    assert.match(source("src/app/page.tsx"), /<PricingPlans/);
    const pricingPage = source("src/app/pricing/page.tsx");
    assert.match(pricingPage, /pageMetadata/);
    assert.match(pricingPage, /path: "\/pricing"/);
    assert.match(pricingPage, /getFormaPlusPriceLabel/);
    assert.match(pricingPage, /pricingMetaDescription/);
    assert.equal(pricingPage.includes("$9.99"), false);
    assert.match(source("src/app/sitemap.ts"), /path: "\/pricing"/);
    assert.match(source("src/app/layout.tsx"), /ProductHuntBanner/);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { metadata as pricingMetadata } from "./page";
import { KEEP_OR_RETURN_PATH } from "@/lib/keep-or-return";
import {
  PLAN_COMPARISON_COLUMNS,
  PRICING_EXAMPLES_HEADING,
  RETURNS_SEASON_CTA,
  RETURNS_SEASON_HREF,
  planComparisonRows,
  pricingFaqs,
  pricingIntro,
} from "@/lib/pricing-copy";
import { PRICING_EXAMPLE_REFS, pricingExampleHeadline, pricingExampleVerdicts } from "@/lib/pricing-examples";
import { GUEST_SCANS_PER_MONTH } from "@/lib/scan-quota";
import { absoluteUrl, pricingStructuredData } from "@/lib/seo";
import { getSeoPage, seoPages, serializeJsonLd } from "@/lib/seo-pages";
import { getFormaPlusPriceLabel } from "@/lib/stripe/public-config";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

function publicPricingText(): string {
  const examples = pricingExampleVerdicts();
  const faqs = pricingFaqs();
  const rows = planComparisonRows();
  return [
    pricingIntro(),
    PRICING_EXAMPLES_HEADING,
    RETURNS_SEASON_CTA,
    ...examples.flatMap((example) => [example.itemName, example.headline, example.priceNote, example.href]),
    ...rows.flatMap((row) => [row.feature, row.guest, row.free, row.plus]),
    ...faqs.flatMap((faq) => [faq.question, faq.answer]),
    JSON.stringify(pricingStructuredData(getFormaPlusPriceLabel())),
    String(pricingMetadata.description),
  ].join("\n");
}

describe("pricing page conversion copy", () => {
  it("never prints the signed-in free cap or the Plus fair-use ceiling", () => {
    const text = publicPricingText();
    const files = [
      "src/app/pricing/page.tsx",
      "src/lib/pricing-copy.ts",
      "src/lib/pricing-examples.ts",
      "src/components/pricing-example-verdicts.tsx",
      "src/components/pricing-plan-comparison.tsx",
      "src/lib/seo.ts",
    ];

    assert.equal(/\b8\b/.test(text), false, text);
    assert.equal(text.includes("300"), false, text);
    assert.equal(/8\s+free\s+scans/i.test(text), false);
    assert.equal(/Plus members scanned/i.test(text), false);

    for (const file of files) {
      const contents = source(file);
      assert.equal(contents.includes("300"), false, file);
      assert.equal(/8\s+free\s+scans/i.test(contents), false, file);
      assert.equal(/8\s+scans/i.test(contents), false, file);
      assert.equal(contents.includes("FREE_SCANS_PER_MONTH"), false, file);
      assert.equal(contents.includes("PLUS_FAIR_USE_PER_MONTH"), false, file);
    }

    assert.equal(/\b8\b/.test(source("src/lib/pricing-copy.ts")), false);
    assert.match(text, new RegExp(`${GUEST_SCANS_PER_MONTH} guest scans`));
    assert.match(text, /more free scans/i);
    assert.match(text, /unlimited scans \(generous fair use\)/i);
  });

  it("emits valid FAQPage JSON-LD that matches the visible questions", () => {
    const faqs = pricingFaqs();
    assert.equal(faqs.length >= 4 && faqs.length <= 5, true);
    assert.deepEqual(
      faqs.map((faq) => faq.question),
      [
        "Is Forma really free to try?",
        "Why sign in with Google?",
        "Are prices exact?",
        "What is Keep or Return mode?",
        "Can I cancel Forma Plus anytime?",
      ]
    );
    assert.equal(
      faqs.find((faq) => faq.question === "Are prices exact?")?.answer,
      "No. Forma prices are estimates, not live retailer prices. Confirm the price on the store's site before you buy."
    );

    const data = pricingStructuredData(getFormaPlusPriceLabel());
    const serialized = serializeJsonLd(data);
    assert.equal(serialized.includes("<"), false);
    const parsed = JSON.parse(serialized) as ReturnType<typeof pricingStructuredData>;
    assert.equal(parsed["@context"], "https://schema.org");

    const faq = parsed["@graph"].find((node) => node["@type"] === "FAQPage");
    assert.ok(faq);
    const questions = faq.mainEntity as Array<{
      "@type": string;
      name: string;
      acceptedAnswer: { "@type": string; text: string };
    }>;
    assert.equal(questions.length, faqs.length);
    assert.deepEqual(
      questions.map((question) => question.name),
      faqs.map((item) => item.question)
    );
    assert.deepEqual(
      questions.map((question) => question.acceptedAnswer.text),
      faqs.map((item) => item.answer)
    );
    for (const question of questions) {
      assert.equal(question["@type"], "Question");
      assert.equal(question.acceptedAnswer["@type"], "Answer");
      assert.ok(question.name.trim());
      assert.ok(question.acceptedAnswer.text.trim());
    }

    const page = parsed["@graph"].find((node) => node["@type"] === "WebPage");
    assert.equal(page?.url, absoluteUrl("/pricing"));
    assert.equal(/\b8\b/.test(serialized), false);
    assert.equal(serialized.includes("300"), false);
    assert.equal(/aggregateRating|reviewCount|ratingValue/i.test(serialized), false);

    const pageSource = source("src/app/pricing/page.tsx");
    assert.match(pageSource, /pricingStructuredData/);
    assert.match(pageSource, /serializeJsonLd/);
    assert.match(pageSource, /pricingFaqs/);
    assert.equal(pricingMetadata.alternates?.canonical, absoluteUrl("/pricing"));
  });

  it("resolves three reviewed Buy, Wait, and Skip example cards from live guides", () => {
    const examples = pricingExampleVerdicts();
    assert.equal(examples.length, 3);
    assert.deepEqual(
      examples.map((example) => example.verdict),
      ["Buy", "Wait", "Skip"]
    );
    assert.deepEqual(
      PRICING_EXAMPLE_REFS.map((ref) => ref.slug),
      ["aritzia-super-puff", "lululemon-align-pant-dupes", "stanley-quencher-dupes"]
    );
    assert.deepEqual(
      examples.map((example) => example.headline),
      [
        "The Aritzia Super Puff cliMATTE ($275 to $298) earns its reputation for serious winter warmth, wind resistance, and a flattering boxy fit that holds up across seasons.",
        "Wait before you pay $98 for the Align High-Rise Pant.",
        "You do not need to spend $45 on the Stanley Quencher H2.0 just for a 40 oz insulated cupholder tumbler.",
      ]
    );
    assert.equal(
      pricingExampleHeadline(
        "You do not need to spend $45 on the Stanley Quencher H2.0 just for a 40 oz insulated cupholder tumbler. Simple Modern delivers the same form factor for $24.99."
      ),
      "You do not need to spend $45 on the Stanley Quencher H2.0 just for a 40 oz insulated cupholder tumbler."
    );

    for (const example of examples) {
      const entry = getSeoPage(example.type, example.slug);
      assert.ok(entry, example.slug);
      assert.equal(entry.reviewed, true, example.slug);
      assert.equal(example.reviewed, true);
      assert.equal(entry.verdict, example.verdict);
      assert.equal(example.itemName, entry.itemName);
      assert.equal(example.href, `/${entry.type}/${entry.slug}`);
      assert.match(example.priceNote, /Estimated price/);
      assert.match(example.priceNote, /checked/);
      assert.equal(example.headline.includes("H2.") && !example.headline.includes("H2.0"), false);
      assert.equal(seoPages.some((page) => page.slug === example.slug && page.reviewed), true);
    }

    const drafts = seoPages.filter((page) => !page.reviewed).map((page) => page.slug);
    for (const slug of drafts) {
      assert.equal(
        examples.some((example) => example.slug === slug),
        false,
        slug
      );
    }

    const cards = source("src/components/pricing-example-verdicts.tsx");
    assert.match(cards, /pricingExampleVerdicts/);
    assert.match(cards, /Read the full verdict/);
    assert.equal(/https?:\/\//.test(cards), false);
    assert.equal(cards.includes("<img"), false);
    assert.equal(cards.includes("next/image"), false);
  });

  it("compares guest, free account, and Plus without treating free features as Plus-only", () => {
    const rows = planComparisonRows();
    assert.deepEqual(
      PLAN_COMPARISON_COLUMNS.map((column) => column.label),
      ["Guest", "Free account", "Forma Plus"]
    );
    assert.deepEqual(
      rows.map((row) => row.feature),
      [
        "Monthly scans",
        "Save verdicts & referral link",
        "Keep or Return check",
        "Prices, secondhand, and dupes",
        "Cancel anytime",
      ]
    );
    assert.equal(rows[0]?.guest, `${GUEST_SCANS_PER_MONTH} guest scans`);
    assert.equal(rows[0]?.free, "More free scans with Google");
    assert.equal(rows[0]?.plus, "Unlimited scans (generous fair use)");
    assert.equal(rows[3]?.guest, rows[3]?.plus);
    assert.equal(rows[1]?.free, rows[1]?.plus);
    assert.equal(RETURNS_SEASON_HREF, KEEP_OR_RETURN_PATH);
    assert.equal(RETURNS_SEASON_CTA, "Already bought it? Try Keep or Return");

    const page = source("src/app/pricing/page.tsx");
    assert.match(page, /PricingExampleVerdicts/);
    assert.match(page, /PricingPlanComparison/);
    assert.match(page, /RETURNS_SEASON_CTA/);
    assert.match(page, /getFormaPlusPriceLabel/);
    assert.match(page, /PricingUpgradeButton/);
    assert.match(page, /resumeCheckout=\{false\}/);
    assert.equal(page.includes("$9.99"), false);
    assert.equal(page.includes("Cancel anytime"), false);
    assert.equal(page.includes("Stripe handles checkout"), false);
    assert.match(source("src/components/pricing-plans.tsx"), /PLUS_RENEWAL/);
    assert.match(
      pricingFaqs().find((faq) => faq.question === "Can I cancel Forma Plus anytime?")?.answer ?? "",
      /cancel anytime/i
    );

    const comparison = source("src/components/pricing-plan-comparison.tsx");
    assert.match(comparison, /md:hidden/);
    assert.match(comparison, /hidden w-full table-fixed/);
    assert.equal(comparison.includes("overflow-x-auto"), false);
  });
});

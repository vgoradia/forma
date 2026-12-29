import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import { generateMockAnalysis } from "./mock-analysis";
import { FORMA_PLUS_PERKS } from "./plus-perks";
import { publicReviewSignal } from "./review-signal";
import { FREE_SCANS_PER_MONTH, GUEST_SCANS_PER_MONTH } from "./scan-quota";
import { sanitizeProductAnalysis } from "./scan-validation";
import { SAMPLE_DRESS_PRODUCT, SAMPLE_HERO_IMAGE, sampleVerdictPreview } from "./sample-verdict";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

const PUBLIC_COPY = [
  "src/app/page.tsx",
  "src/app/about/page.tsx",
  "src/app/layout.tsx",
  "src/app/(app)/scan/page.tsx",
  "src/app/(app)/scan/scan-content.tsx",
  "src/app/onboarding/page.tsx",
  "src/lib/demo-data.ts",
  "src/components/analysis-detail.tsx",
  "src/components/forma-plus-cta.tsx",
  "src/components/scan-quota-banner.tsx",
  "src/components/scan-limit-panel.tsx",
  "src/components/shared-verdict-view.tsx",
  "src/app/pricing/page.tsx",
  "src/components/pricing-plans.tsx",
  "src/components/product-hunt-banner.tsx",
  "src/components/marketing-header.tsx",
  "src/lib/pricing-copy.ts",
  "src/lib/product-hunt.ts",
  "src/app/keep-or-return/page.tsx",
  "src/lib/keep-or-return.ts",
  "src/lib/pricing-examples.ts",
  "src/components/pricing-example-verdicts.tsx",
  "src/components/pricing-plan-comparison.tsx",
];

describe("launch claims", () => {
  it("keeps the published scan caps", () => {
    assert.equal(GUEST_SCANS_PER_MONTH, 3);
    assert.equal(FREE_SCANS_PER_MONTH, 8);
  });

  it("uses the burgundy cowl launch scan as the public sample", () => {
    const analysis = sanitizeProductAnalysis(generateMockAnalysis("dress"));
    const preview = sampleVerdictPreview();
    const amazon = analysis.alternatives.find((alt) => alt.brand === "Amazon");
    const hm = analysis.alternatives.find((alt) => alt.brand === "H&M");

    assert.equal(analysis.identifiedProduct.name, "Burgundy Cowl Neck Slip Dress");
    assert.match(analysis.identifiedProduct.description, /burgundy/i);
    assert.match(analysis.identifiedProduct.description, /cowl/i);
    assert.equal(/ball gown|reformation|juliette/i.test(analysis.identifiedProduct.description), false);
    assert.equal(analysis.identifiedProduct.imageUrl, SAMPLE_HERO_IMAGE);
    assert.equal(analysis.identifiedProduct.confidence, SAMPLE_DRESS_PRODUCT.confidence);
    assert.equal(analysis.verdict.recommendation, "buy");

    assert.deepEqual(
      analysis.prices.map((price) => [price.retailer, price.price]),
      [
        ["ASOS", 68],
        ["Revolve", 85],
      ]
    );
    assert.equal(analysis.prices.every((price) => price.estimated === true && price.priceVerified === false), true);
    assert.equal(analysis.prices.some((price) => price.retailer === "Amazon"), false);
    const links = [
      ...analysis.prices.map((price) => price.url),
      ...analysis.alternatives.map((alt) => alt.url),
      analysis.lowestPrice.url,
    ].join(" ");
    assert.equal(/205104865|SRGR-WD26|lilysilk\.com|B0C5CLMHD7/.test(links), false);
    assert.equal(analysis.lowestPrice.retailer, "Revolve");
    assert.equal(analysis.lowestPrice.price, 85);
    assert.equal(analysis.lowestPrice.estimated, true);

    assert.equal(analysis.alternatives.length, 2);
    assert.equal(analysis.alternatives.some((alt) => /lulus|silk laundry/i.test(alt.brand)), false);
    assert.equal(amazon?.price, 62);
    assert.equal(amazon?.tier, "similar");
    assert.match(amazon?.reason ?? "", /same look/i);
    assert.match(amazon?.reason ?? "", /78%/);
    assert.match(amazon?.reason ?? "", /not the identical dress/i);
    assert.equal(hm?.price, 45);
    assert.equal(hm?.tier, "dupe");
    assert.equal(hm?.reason, "Similar slip silhouette at a lower price. Good for a budget-conscious buy.");
    assert.equal(/cowl/i.test(hm?.reason ?? ""), false);
    assert.deepEqual(
      analysis.secondhand.platforms.map((platform) => [platform.name, platform.price]),
      [
        ["Depop", 35],
        ["Vestiaire Collective", 40],
        ["Poshmark", 38],
      ]
    );
    assert.match(analysis.secondhand.platforms[1]?.url ?? "", /vestiairecollective\.com/);
    assert.equal(analysis.secondhand.platforms.every((platform) => platform.estimated === true), true);
    assert.equal(analysis.stylingTips.some((tip) => /sample photo/i.test(tip)), false);
    assert.equal(analysis.outfitSuggestions.some((outfit) => /sample photo/i.test(outfit.reason)), false);

    assert.equal(analysis.reviewSummary.overallRating, 0);
    assert.equal(analysis.reviewSummary.totalReviews, 0);
    assert.equal(/\d(?:\.\d+)?\s+from\s+\d[\d,]*\s+reviews/i.test(JSON.stringify(analysis.reviewSummary)), false);
    assert.match(analysis.verdict.reasoning, /\$62\.00/);
    assert.match(analysis.verdict.reasoning, /\$85\.00/);

    assert.equal(preview.title, analysis.identifiedProduct.name);
    assert.equal(preview.price, 85);
    assert.equal(preview.retailer, "Revolve");
    assert.equal(preview.imageUrl, SAMPLE_HERO_IMAGE);
    assert.equal(preview.matchPercent, 78);

    assert.deepEqual(
      analysis.alternatives.map((alt) => alt.brand).sort(),
      ["Amazon", "H&M"]
    );
    for (const alt of analysis.alternatives) {
      assert.equal(typeof alt.imageUrl, "string");
      assert.match(alt.imageUrl ?? "", /^\/sample-alt-.+\.webp$/);
      assert.equal(alt.imageUrl?.startsWith("http"), false);
      assert.equal(existsSync(path.join(root, "public", alt.imageUrl!.slice(1))), true, alt.imageUrl);
    }
    assert.equal(existsSync(path.join(root, "public/sample-alt-lulus.webp")), false);
    assert.equal(existsSync(path.join(root, "public/sample-alt-silk.webp")), false);

    const hostOf = (url: string) => new URL(url).hostname.replace(/^www\d?\./, "");
    const hostFor: Record<string, string> = {
      Amazon: "amazon.com",
      "H&M": "hm.com",
      ASOS: "asos.com",
      Revolve: "revolve.com",
      Depop: "depop.com",
      "Vestiaire Collective": "vestiairecollective.com",
      Poshmark: "poshmark.com",
    };
    for (const price of analysis.prices) {
      assert.equal(hostOf(price.url), hostFor[price.retailer], price.retailer);
    }
    assert.equal(hostOf(analysis.lowestPrice.url), "revolve.com");
    for (const alt of analysis.alternatives) {
      assert.equal(hostOf(alt.url), hostFor[alt.brand], alt.brand);
    }
    for (const platform of analysis.secondhand.platforms) {
      assert.equal(hostOf(platform.url), hostFor[platform.name], platform.name);
    }
  });

  it("does not present a model review count as a verified rating", () => {
    const signal = publicReviewSignal({
      overallRating: 4.3,
      totalReviews: 847,
      summary: "Shoppers mention the drape.",
      pros: ["Drape"],
      cons: ["Care"],
    });
    const text = JSON.stringify(signal);
    assert.equal(text.includes("4.3"), false);
    assert.equal(text.includes("847"), false);
    assert.equal(text.includes("from"), false);
    assert.match(signal.note, /Not a verified retailer rating or review count/);
    assert.equal(signal.summary, "Shoppers mention the drape.");
    assert.deepEqual(signal.pros, ["Drape"]);
  });

  it("lists only Plus perks the product delivers beyond the free scan", () => {
    assert.deepEqual(
      [...FORMA_PLUS_PERKS],
      [
        "Unlimited scans (generous fair use)",
        "Cancel anytime from Profile",
      ]
    );
    assert.equal(/\bdupe/i.test(FORMA_PLUS_PERKS.join("\n")), false);
    const cta = source("src/components/forma-plus-cta.tsx");
    assert.equal(cta.includes("Dupes and alternatives"), false);
    assert.equal(cta.includes("Saved verdicts across devices"), false);
    assert.equal(cta.includes("keeps your verdicts"), false);
    assert.match(source("src/components/scan-quota-banner.tsx"), /getFormaPlusPriceLabel/);
    assert.match(source("src/components/scan-quota-banner.tsx"), /Go unlimited with Forma Plus/);
    assert.match(source("src/app/(app)/profile/page.tsx"), /<FormaPlusBanner/);
    assert.equal(source("src/app/(app)/profile/page.tsx").includes("Add in Forma Plus"), false);
    const auth = source("src/components/auth-ui.tsx");
    assert.equal(auth.includes("AUTH.md"), false);
    assert.equal(auth.includes("env vars"), false);
    assert.match(auth, /if \(!configured\)/);
  });

  it("tells signed-in users that scan history is saved to the account", () => {
    const login = source("src/app/login/login-content.tsx");
    assert.match(
      login,
      /Sign-in creates your account automatically and saves your scan history to it\./
    );
    assert.match(
      login,
      /Sign in with Google or email for more free scans\. Verdicts save to your account\. Guests can still scan free — no account required\./
    );
    assert.equal(login.includes("for Plus and alerts"), false);
    assert.equal(login.includes("saves locally for now"), false);
    assert.equal(/\bfree scans?\b.*\b8\b|\b8\b.*\bfree scans?\b/i.test(login), false);

    const home = source("src/app/(app)/home/page.tsx");
    assert.equal(home.includes("cloud sync coming"), false);
    assert.match(home, /Scans you save are stored on your account\./);
    assert.match(home, /Scan history stays on this device until you sign in\./);

    const profile = source("src/app/(app)/profile/page.tsx");
    assert.match(profile, /Guest · \$\{scans\.length\} scans saved locally/);
    assert.match(profile, /\$\{scans\.length\} scans stored locally/);
    assert.match(profile, /\$\{scans\.length\} scans saved to your account/);
    assert.match(profile, /profile\.isAuthenticated[\s\S]*scans saved to your account/);
  });

  it("drops the unverified speed and retailer-count claims from public pages", () => {
    const forbidden = [
      /under 20 seconds/i,
      /10[–-]20/,
      /18\+?\s*retailers/i,
      /retailers compared/i,
      /Reformation Juliette/i,
      /Silk Slip Midi/i,
      /Red Satin Ball Gown/i,
      /ball gown/i,
      /sample photo does not show/i,
      /AUTH\.md/,
      /\$178/,
      /4 dupes/i,
      /from \{analysis\.reviewSummary\.totalReviews/,
      /from \{verdict\.reviews\.totalReviews/,
    ];

    for (const file of PUBLIC_COPY) {
      const text = source(file);
      for (const pattern of forbidden) {
        assert.equal(pattern.test(text), false, `${file} still matches ${pattern}`);
      }
    }

    assert.match(source("src/app/page.tsx"), /sampleVerdictPreview/);
    assert.match(source("src/components/analysis-detail.tsx"), /Sample of a real scan/);
    assert.match(source("src/components/analysis-detail.tsx"), /publicReviewSignal/);
    assert.match(source("src/components/shared-verdict-view.tsx"), /publicReviewSignal/);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "vitest";
import {
  GUIDE_EMAIL_HEADING,
  GUIDE_EMAIL_HELPER,
  KEEP_OR_RETURN_GUIDE_CTA,
  guideEmailSource,
} from "@/components/seo-landing-page";
import { EMAIL_SIGNUP_SOURCES } from "@/lib/email-signup";

const root = process.cwd();

function source(relativePath: string): string {
  return readFileSync(path.join(root, relativePath), "utf8");
}

describe("guide conversion cards", () => {
  it("uses honest email copy and the keep-or-return seasonal CTA", () => {
    assert.equal(GUIDE_EMAIL_HEADING, "Want our next worth-it & dupe verdicts?");
    assert.match(GUIDE_EMAIL_HELPER, /return-season roundups/);
    assert.match(GUIDE_EMAIL_HELPER, /no spam/);
    assert.equal(/price drop/i.test(`${GUIDE_EMAIL_HEADING} ${GUIDE_EMAIL_HELPER}`), false);
    assert.equal(/alert/i.test(`${GUIDE_EMAIL_HEADING} ${GUIDE_EMAIL_HELPER}`), false);
    assert.equal(
      KEEP_OR_RETURN_GUIDE_CTA,
      "Already bought it or got it as a gift? Check whether to keep or return it →"
    );

    assert.equal(guideEmailSource("worth-it"), EMAIL_SIGNUP_SOURCES.guideWorthIt);
    assert.equal(guideEmailSource("dupes"), EMAIL_SIGNUP_SOURCES.guideDupes);
    assert.equal(guideEmailSource("hub"), EMAIL_SIGNUP_SOURCES.guidesHub);

    const landing = source("src/components/seo-landing-page.tsx");
    const worthItHub = source("src/app/worth-it/page.tsx");
    const dupesHub = source("src/app/dupes/page.tsx");
    for (const file of [worthItHub, dupesHub]) {
      assert.match(file, /GuideConversionCards/);
      assert.equal(/price drop/i.test(file), false);
    }
    assert.equal(/price drop/i.test(landing), false);
    assert.match(landing, /href=\{KEEP_OR_RETURN_PATH\}/);
    assert.match(landing, /EmailSignupForm/);

    const page = landing.slice(landing.indexOf("export function SeoLandingPage"));
    const verdictAt = page.indexOf("Your verdict");
    const scanAt = page.indexOf("<ScanYourOwn");
    const calloutAt = page.indexOf("<KeepOrReturnGuideCta");
    const priceAt = page.indexOf("price-heading");
    const emailAt = page.indexOf("<GuideEmailSignup");
    assert.equal(verdictAt >= 0 && scanAt > verdictAt, true);
    assert.equal(calloutAt > scanAt, true);
    assert.equal(priceAt > calloutAt, true);
    assert.equal(emailAt > priceAt, true);
    assert.equal(page.includes("<GuideConversionCards"), false);
    assert.match(page, /<KeepOrReturnGuideCta className="mt-3" \/>/);
  });
});

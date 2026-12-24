import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { EMAIL_SIGNUP_SOURCES, normalizeSignupSource } from "./email-signup";

describe("email signup sources", () => {
  it("keeps the guide and hub source values the API already accepts", () => {
    for (const source of Object.values(EMAIL_SIGNUP_SOURCES)) {
      assert.equal(normalizeSignupSource(source), source);
      assert.equal(source.length <= 40, true);
    }
    assert.equal(EMAIL_SIGNUP_SOURCES.guideWorthIt, "guide_worth_it");
    assert.equal(EMAIL_SIGNUP_SOURCES.guideDupes, "guide_dupes");
    assert.equal(EMAIL_SIGNUP_SOURCES.guidesHub, "guides_hub");
    assert.equal(EMAIL_SIGNUP_SOURCES.keepOrReturn, "keep_or_return");
  });

  it("strips unsafe characters and falls back when the source is empty", () => {
    assert.equal(normalizeSignupSource("Guide Worth It!"), "guideworthit");
    assert.equal(normalizeSignupSource("  GUIDE_DUPES  "), "guide_dupes");
    assert.equal(normalizeSignupSource(""), "unknown");
    assert.equal(normalizeSignupSource(null), "unknown");
  });
});

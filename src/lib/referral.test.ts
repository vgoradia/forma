import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import {
  REFERRAL_COOKIE_MAX_AGE,
  REFERRAL_COOKIE_NAME,
  applyIncomingReferralCookie,
  isReferralCode,
  normalizeReferralCode,
  parseCookieHeader,
  personalReferralUrl,
  readReferralCookieFromHeader,
  referralCodeFromUserId,
  referralCookieOptions,
  shouldAttributeReferral,
} from "./referral";
import { buildShareUrl, getVerdictSharePayload } from "./share-url";

describe("referral codes", () => {
  it("accepts 8-character lowercase alphanumeric codes and normalizes case", () => {
    assert.equal(normalizeReferralCode("AbC12345"), "abc12345");
    assert.equal(normalizeReferralCode("  zz99yy88  "), "zz99yy88");
    assert.equal(isReferralCode("abc12345"), true);
  });

  it("rejects invalid, short, long, and untrusted values", () => {
    assert.equal(normalizeReferralCode("producthunt"), null);
    assert.equal(normalizeReferralCode("abc1234"), null);
    assert.equal(normalizeReferralCode("abc123456"), null);
    assert.equal(normalizeReferralCode("abc-2345"), null);
    assert.equal(normalizeReferralCode("abc 2345"), null);
    assert.equal(normalizeReferralCode("<script>"), null);
    assert.equal(normalizeReferralCode(""), null);
    assert.equal(normalizeReferralCode(null), null);
    assert.equal(normalizeReferralCode(12), null);
  });

  it("derives a stable URL-safe code from a user id", async () => {
    const first = await referralCodeFromUserId("user-1");
    const again = await referralCodeFromUserId("user-1");
    const other = await referralCodeFromUserId("user-2");
    assert.equal(first, again);
    assert.match(first, /^[a-z0-9]{8}$/);
    assert.notEqual(first, other);
  });
});

describe("referral cookies", () => {
  it("parses forma_ref from a Cookie header and sanitizes the value", () => {
    assert.equal(parseCookieHeader("a=1; forma_ref=AbC12345; b=2", REFERRAL_COOKIE_NAME), "AbC12345");
    assert.equal(readReferralCookieFromHeader("forma_ref=AbC12345"), "abc12345");
    assert.equal(readReferralCookieFromHeader("forma_ref=producthunt"), null);
    assert.equal(readReferralCookieFromHeader("other=abc12345"), null);
    assert.equal(readReferralCookieFromHeader(null), null);
  });

  it("uses a 30-day SameSite=Lax Path=/ cookie", () => {
    const options = referralCookieOptions(true);
    assert.equal(REFERRAL_COOKIE_NAME, "forma_ref");
    assert.equal(options.maxAge, REFERRAL_COOKIE_MAX_AGE);
    assert.equal(options.maxAge, 60 * 60 * 24 * 30);
    assert.equal(options.sameSite, "lax");
    assert.equal(options.path, "/");
  });

  it("sets the cookie for a valid ?ref= and ignores Product Hunt and junk values", () => {
    const valid = new NextRequest("https://www.shopwithforma.com/scan?ref=AbC12345");
    const validResponse = NextResponse.next();
    applyIncomingReferralCookie(valid, validResponse);
    assert.equal(validResponse.cookies.get(REFERRAL_COOKIE_NAME)?.value, "abc12345");

    const productHunt = new NextRequest("https://www.shopwithforma.com/?ref=producthunt");
    const productHuntResponse = NextResponse.next();
    applyIncomingReferralCookie(productHunt, productHuntResponse);
    assert.equal(productHuntResponse.cookies.get(REFERRAL_COOKIE_NAME), undefined);

    const invalid = new NextRequest("https://www.shopwithforma.com/scan?ref=../etc");
    const invalidResponse = NextResponse.next();
    applyIncomingReferralCookie(invalid, invalidResponse);
    assert.equal(invalidResponse.cookies.get(REFERRAL_COOKIE_NAME), undefined);
  });
});

describe("referral attribution rules", () => {
  it("attributes a valid foreign code when the user has no prior referrer", () => {
    assert.equal(
      shouldAttributeReferral({
        cookieCode: "abc12345",
        ownCode: "zzzz9999",
        existingReferredBy: null,
      }),
      true
    );
  });

  it("rejects self-referral, invalid cookies, and users who already have referred_by", () => {
    assert.equal(
      shouldAttributeReferral({
        cookieCode: "abc12345",
        ownCode: "ABC12345",
        existingReferredBy: null,
      }),
      false
    );
    assert.equal(
      shouldAttributeReferral({
        cookieCode: "nope",
        ownCode: "zzzz9999",
        existingReferredBy: null,
      }),
      false
    );
    assert.equal(
      shouldAttributeReferral({
        cookieCode: "abc12345",
        ownCode: "zzzz9999",
        existingReferredBy: "friend01",
      }),
      false
    );
  });
});

describe("share URLs with referral codes", () => {
  it("appends a sanitized ref and keeps existing UTM params", () => {
    const url = buildShareUrl("/v/abcdefghij", "https://www.shopwithforma.com", "AbC12345");
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("utm_source"), "share");
    assert.equal(parsed.searchParams.get("utm_medium"), "referral");
    assert.equal(parsed.searchParams.get("utm_campaign"), "forma");
    assert.equal(parsed.searchParams.get("ref"), "abc12345");
  });

  it("does not append an invalid ref", () => {
    const url = buildShareUrl("/scan", "https://www.shopwithforma.com", "producthunt");
    assert.equal(new URL(url).searchParams.has("ref"), false);
  });

  it("preserves UTM params already on the path when adding ref", () => {
    const url = buildShareUrl(
      "/v/abcdefghij?utm_source=share&utm_medium=referral&utm_campaign=forma",
      "https://www.shopwithforma.com",
      "abc12345"
    );
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("utm_source"), "share");
    assert.equal(parsed.searchParams.get("ref"), "abc12345");
  });

  it("includes ref on verdict share payloads when provided", () => {
    const payload = getVerdictSharePayload({
      productTitle: "Nike Court",
      recommendation: "buy",
      headline: "Buy it",
      lowestPrice: "$80.00",
      retailer: "Nike",
      path: "/v/abcdefghij",
      ref: "abc12345",
    });
    assert.match(payload.url, /[?&]ref=abc12345/);
    assert.match(payload.url, /utm_source=share/);
  });

  it("builds the personal scan link from a referral code", () => {
    assert.equal(
      personalReferralUrl("abc12345"),
      "https://www.shopwithforma.com/scan?ref=abc12345"
    );
  });
});

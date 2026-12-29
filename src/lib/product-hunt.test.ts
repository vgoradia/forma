import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  PRODUCT_HUNT_DISMISS_KEY,
  PRODUCT_HUNT_GUEST_EMPTY,
  PRODUCT_HUNT_SESSION_KEY,
  PRODUCT_HUNT_WELCOME,
  dismissProductHuntBanner,
  isAppShellPath,
  isProductHuntVisit,
  productHuntBannerCopy,
  productHuntBannerVisible,
  readProductHuntBannerVisible,
  rememberProductHuntVisit,
  type FlagStore,
} from "./product-hunt";

function memoryStore(): FlagStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("Product Hunt welcome", () => {
  it("uses the launch line and does not offer a discount", () => {
    assert.equal(
      PRODUCT_HUNT_WELCOME,
      "Hey Product Hunt 👋 Scan a find free. No sign-up needed."
    );
    assert.equal(
      PRODUCT_HUNT_GUEST_EMPTY,
      "Hey Product Hunt 👋 Out of guest scans? Sign in with Google or email for more free scans."
    );
    for (const line of [PRODUCT_HUNT_WELCOME, PRODUCT_HUNT_GUEST_EMPTY]) {
      assert.equal(/discount|coupon|% off|promo/i.test(line), false);
      assert.equal(line.includes("300"), false);
      assert.equal(/\b8\b/.test(line), false);
    }
    assert.deepEqual(productHuntBannerCopy({ isGuest: true, remaining: 3, quotaLoading: false }), {
      message: PRODUCT_HUNT_WELCOME,
      href: "/scan",
    });
    assert.deepEqual(productHuntBannerCopy({ isGuest: true, remaining: 0, quotaLoading: true }), {
      message: PRODUCT_HUNT_WELCOME,
      href: "/scan",
    });
    assert.deepEqual(productHuntBannerCopy({ isGuest: false, remaining: 0, quotaLoading: false }), {
      message: PRODUCT_HUNT_WELCOME,
      href: "/scan",
    });
    assert.deepEqual(productHuntBannerCopy({ isGuest: true, remaining: 0, quotaLoading: false }), {
      message: PRODUCT_HUNT_GUEST_EMPTY,
      href: "/login?next=/scan",
    });
  });

  it("matches only ref=producthunt or utm_source=producthunt", () => {
    assert.equal(isProductHuntVisit({ ref: "producthunt" }), true);
    assert.equal(isProductHuntVisit({ utm_source: "producthunt" }), true);
    assert.equal(isProductHuntVisit({ ref: " ProductHunt " }), true);
    assert.equal(isProductHuntVisit({ ref: "producthunt", utm_source: "twitter" }), true);
    assert.equal(isProductHuntVisit({ ref: "twitter", utm_source: "email" }), false);
    assert.equal(isProductHuntVisit({ ref: "product-hunt" }), false);
    assert.equal(isProductHuntVisit({ ref: "producthuntextra" }), false);
    assert.equal(isProductHuntVisit({ ref: null, utm_source: null }), false);
    assert.equal(isProductHuntVisit({}), false);
  });

  it("persists for the session and stays hidden after dismiss", () => {
    const store = memoryStore();
    assert.equal(readProductHuntBannerVisible({ ref: "newsletter" }, store), false);
    assert.equal(store.getItem(PRODUCT_HUNT_SESSION_KEY), null);

    assert.equal(readProductHuntBannerVisible({ ref: "producthunt" }, store), true);
    assert.equal(store.getItem(PRODUCT_HUNT_SESSION_KEY), "1");
    assert.equal(readProductHuntBannerVisible({}, store), true);
    assert.equal(readProductHuntBannerVisible({ utm_source: "email" }, store), true);

    dismissProductHuntBanner(store);
    assert.equal(store.getItem(PRODUCT_HUNT_DISMISS_KEY), "1");
    assert.equal(readProductHuntBannerVisible({ ref: "producthunt" }, store), false);
    assert.equal(readProductHuntBannerVisible({ utm_source: "producthunt" }, store), false);
  });

  it("shows for utm_source alone and remembers that visit", () => {
    const store = memoryStore();
    assert.equal(productHuntBannerVisible({ utm_source: "producthunt" }, store), true);
    assert.equal(store.getItem(PRODUCT_HUNT_SESSION_KEY), null);
    rememberProductHuntVisit({ utm_source: "producthunt" }, store);
    assert.equal(store.getItem(PRODUCT_HUNT_SESSION_KEY), "1");
    assert.equal(productHuntBannerVisible({}, store), true);
    assert.equal(readProductHuntBannerVisible({}, store), true);
  });

  it("clears the fixed app sidebar only on app routes", () => {
    assert.equal(isAppShellPath("/scan"), true);
    assert.equal(isAppShellPath("/analysis/demo"), true);
    assert.equal(isAppShellPath("/home"), true);
    assert.equal(isAppShellPath("/profile"), true);
    assert.equal(isAppShellPath("/"), false);
    assert.equal(isAppShellPath("/pricing"), false);
    assert.equal(isAppShellPath("/about"), false);
    assert.equal(isAppShellPath("/scanner"), false);
  });
});

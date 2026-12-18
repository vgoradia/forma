import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  SCAN_CHECKOUT_CANCELED_PATH,
  SCAN_UPGRADE_RESUME_PATH,
  checkoutRequestInit,
  checkoutReturnPath,
  stripeCancelUrl,
  stripeSuccessUrl,
} from "./checkout-return";

const APP = "https://www.shopwithforma.com";

describe("checkout returnTo", () => {
  it("accepts a scan resume path and rejects open redirects", () => {
    assert.equal(checkoutReturnPath(SCAN_UPGRADE_RESUME_PATH), "/scan?resume=1");
    assert.equal(checkoutReturnPath("/pricing?upgrade=1"), "/pricing?upgrade=1");
    assert.equal(checkoutReturnPath("/"), "/");

    const rejected = [
      "//evil.example",
      "//evil.example/scan",
      "/\\evil.example",
      "https://evil.example/scan",
      "http://evil.example",
      "javascript:alert(1)",
      "scan",
      "",
      "/%2f%2fevil.example",
      "/%09/evil.com",
      "/scan\n/evil",
      "/scan\t",
      " /scan",
    ];
    for (const value of rejected) {
      assert.equal(checkoutReturnPath(value), null, value);
    }
    assert.equal(checkoutReturnPath(null), null);
    assert.equal(checkoutReturnPath(undefined), null);
    assert.equal(checkoutReturnPath(1), null);
    assert.equal(checkoutReturnPath({ path: "/scan" }), null);
  });

  it("keeps the Stripe session placeholder literal and encodes returnTo", () => {
    assert.equal(
      stripeSuccessUrl(APP, null),
      "https://www.shopwithforma.com/plus/success?session_id={CHECKOUT_SESSION_ID}"
    );
    assert.equal(
      stripeSuccessUrl(APP, "/scan?resume=1"),
      "https://www.shopwithforma.com/plus/success?session_id={CHECKOUT_SESSION_ID}&returnTo=%2Fscan%3Fresume%3D1"
    );
    assert.equal(stripeSuccessUrl(APP, "/scan?resume=1").includes("%7BCHECKOUT_SESSION_ID%7D"), false);

    assert.equal(stripeCancelUrl(APP, null), "https://www.shopwithforma.com/profile?billing=canceled");
    assert.equal(stripeCancelUrl(APP, "/pricing"), "https://www.shopwithforma.com/profile?billing=canceled");
    assert.equal(
      stripeCancelUrl(APP, SCAN_UPGRADE_RESUME_PATH),
      `https://www.shopwithforma.com${SCAN_CHECKOUT_CANCELED_PATH}`
    );
    assert.equal(stripeCancelUrl(`${APP}/`, "/scan?resume=1"), `https://www.shopwithforma.com${SCAN_CHECKOUT_CANCELED_PATH}`);
  });

  it("sends no body unless returnTo is a safe relative path", () => {
    assert.deepEqual(checkoutRequestInit(), { method: "POST" });
    assert.deepEqual(checkoutRequestInit(null), { method: "POST" });
    assert.deepEqual(checkoutRequestInit("//evil.example"), { method: "POST" });
    assert.deepEqual(checkoutRequestInit("/scan?resume=1"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnTo: "/scan?resume=1" }),
    });
  });
});
